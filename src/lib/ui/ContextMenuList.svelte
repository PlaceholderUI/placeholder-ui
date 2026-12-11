<script lang="ts" module>
	import type { ContextMenuItem } from './ContextMenu.svelte';

	const MODIFIER_SYMBOLS: Record<string, string> = {
		'⌘': 'Meta',
		'⌃': 'Control',
		'⌥': 'Alt',
		'⇧': 'Shift'
	};

	const MODIFIERS: Record<string, string> = {
		cmd: 'Meta',
		command: 'Meta',
		meta: 'Meta',
		win: 'Meta',
		ctrl: 'Control',
		control: 'Control',
		alt: 'Alt',
		opt: 'Alt',
		option: 'Alt',
		shift: 'Shift'
	};

	const KEYS: Record<string, string> = {
		del: 'Delete',
		delete: 'Delete',
		'⌦': 'Delete',
		backspace: 'Backspace',
		'⌫': 'Backspace',
		esc: 'Escape',
		escape: 'Escape',
		'⎋': 'Escape',
		enter: 'Enter',
		return: 'Enter',
		'⏎': 'Enter',
		'↵': 'Enter',
		'↩': 'Enter',
		tab: 'Tab',
		'⇥': 'Tab',
		space: 'Space',
		ins: 'Insert',
		insert: 'Insert',
		home: 'Home',
		end: 'End',
		pgup: 'PageUp',
		pageup: 'PageUp',
		pgdn: 'PageDown',
		pagedown: 'PageDown',
		up: 'ArrowUp',
		'↑': 'ArrowUp',
		down: 'ArrowDown',
		'↓': 'ArrowDown',
		left: 'ArrowLeft',
		'←': 'ArrowLeft',
		right: 'ArrowRight',
		'→': 'ArrowRight'
	};

	/**
	 * A shortcut hint (`⌘C`, `Ctrl+Shift+K`, `⌥⌘ArrowUp`, `Del`, `F2`) as an `aria-keyshortcuts`
	 * value (`Meta+C`). Undefined when it can't be read as one key combination.
	 */
	function toKeyShortcut(hint: string | undefined): string | undefined {
		if (!hint?.trim()) return undefined;
		const tokens: string[] = [];
		for (const raw of hint.trim().split(/\s*\+\s*|\s+/)) {
			let token = raw;
			// Peel leading modifier symbols: `⌥⌘C` -> Alt, Meta, `C`.
			while (token.length > 1 && MODIFIER_SYMBOLS[token[0]]) {
				tokens.push(MODIFIER_SYMBOLS[token[0]]);
				token = token.slice(1);
			}
			if (token) tokens.push(token);
		}
		const parts = tokens.map((t) => {
			const lower = t.toLowerCase();
			return MODIFIER_SYMBOLS[t] ?? MODIFIERS[lower] ?? t;
		});
		const key = parts.pop();
		if (!key || !parts.every((p) => Object.values(MODIFIERS).includes(p))) return undefined;
		let name: string | undefined;
		if (KEYS[key.toLowerCase()] || KEYS[key]) name = KEYS[key.toLowerCase()] ?? KEYS[key];
		else if (/^f([1-9]|1\d|2[0-4])$/i.test(key)) name = key.toUpperCase();
		else if ([...key].length === 1 && key !== '+') name = key.toUpperCase();
		if (!name || Object.values(MODIFIERS).includes(name)) return undefined;
		return [...new Set(parts), name].join('+');
	}
</script>

<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import Icon from '#lib/icon/Icon.svelte';
	import { iconChevronRight } from '#lib/icon/index.js';
	import { floating } from '#lib/util/Floating.js';
	import Self from './ContextMenuList.svelte';

	interface Props {
		items: ContextMenuItem[];
		/** Bubbles a chosen (leaf) item up to the root ContextMenu. */
		onSelect: (item: ContextMenuItem) => void;
		/** Nesting level — only the top level applies `minWidth`. */
		depth?: number;
		minWidth?: string;
		/** Set on submenus: closes this level and returns focus to its parent item. */
		onBack?: () => void;
		/** Id for the `role="menu"` element (top level), referenced by the trigger's `aria-controls`. */
		id?: string;
		/** Rendered above the items, inside the menu surface (the search field). */
		header?: Snippet;
		/** Shown in place of the items when there are none (no search matches). */
		emptyText?: string;
		/** ArrowUp on the first item calls this instead of wrapping (moves back to the search field). */
		onExitTop?: () => void;
		/** Accessible name of the menu (aria-label). */
		label?: string;
		/** Id(s) of the element(s) naming the menu (aria-labelledby): the anchor, or the parent item. */
		labelledby?: string;
		/**
		 * Index of an item to highlight while focus stays elsewhere (the search field, which points
		 * at it with aria-activedescendant). Item ids are `${id}-item-${index}`.
		 */
		activeIndex?: number | null;
	}

	let {
		items,
		onSelect,
		depth = 0,
		minWidth = '',
		onBack,
		id,
		header,
		emptyText = '',
		onExitTop,
		label,
		labelledby,
		activeIndex = null
	}: Props = $props();

	const uid = $props.id();

	/** Prefix for item and submenu ids. */
	let listId = $derived(id || `pui-ctxmenu-${uid}`);
	const itemId = (i: number) => `${listId}-item-${i}`;
	const submenuId = (i: number) => `${listId}-item-${i}-menu`;

	let listEl = $state<HTMLUListElement | null>(null);
	let buttonEls = $state<HTMLButtonElement[]>([]);

	// Only one submenu per list can be open at a time.
	let hoverIndex = $state<number | null>(null);
	let submenuEl = $state<HTMLElement | null>(null);
	let flipLeft = $state(false);

	// Disabled items with a reason show it beside the item while hovered or focused.
	let reasonHover = $state<number | null>(null);
	let reasonFocus = $state<number | null>(null);
	let reasonIndex = $derived.by(() => {
		const i = reasonHover ?? reasonFocus;
		return i !== null && items[i]?.disabled && items[i]?.disabledReason ? i : null;
	});

	const focusOpts = { preventScroll: true };

	const isDisabled = (el: Element | null | undefined) =>
		el?.getAttribute('aria-disabled') === 'true';

	/** This list's own item buttons (not those of an open submenu), in order. */
	function ownButtons(): HTMLButtonElement[] {
		if (!listEl) return [];
		return Array.from(listEl.children)
			.map((li) => li.querySelector<HTMLButtonElement>('[role="menuitem"]'))
			.filter((b): b is HTMLButtonElement => !!b);
	}

	function onItemEnter(i: number, item: ContextMenuItem) {
		hoverIndex = item.children?.length && !item.disabled ? i : null;
		reasonHover = i;
		// Keep focus with the pointer so a submenu closing under it never drops focus to <body>.
		// Disabled rows stay focusable (aria-disabled), so they can take it too.
		(buttonEls[i] ?? listEl)?.focus(focusOpts);
	}

	async function openSubmenu(i: number) {
		hoverIndex = i;
		await tick();
		const first =
			submenuEl?.querySelector<HTMLButtonElement>(
				'[role="menuitem"]:not([aria-disabled="true"])'
			) ?? submenuEl?.querySelector<HTMLButtonElement>('[role="menuitem"]');
		first?.focus(focusOpts);
	}

	function closeSubmenu(i: number) {
		hoverIndex = null;
		buttonEls[i]?.focus(focusOpts);
	}

	function handleClick(item: ContextMenuItem, i: number) {
		if (item.disabled || item.separator) return;
		if (item.children?.length) {
			void openSubmenu(i);
			return;
		}
		onSelect(item);
	}

	function onKey(event: KeyboardEvent) {
		const target = event.target;
		// Only handle keys aimed at this level (the list itself or one of its own items);
		// nested lists handle their own.
		if (
			!listEl ||
			!(target instanceof HTMLElement) ||
			(target !== listEl && target.closest('[role="menu"]') !== listEl)
		)
			return;

		const handled = () => {
			event.preventDefault();
			event.stopPropagation();
		};

		if (event.key === 'ArrowRight') {
			const index = Array.from(listEl.children).indexOf(target.closest('li') as Element);
			const item = items[index];
			if (!item?.children?.length || item.disabled) return;
			handled();
			void openSubmenu(index);
			return;
		}
		if ((event.key === 'ArrowLeft' || event.key === 'Escape') && onBack) {
			handled();
			onBack();
			return;
		}
		// Enter/Space on a disabled item does nothing (it is a real <button>, so block the click).
		if ((event.key === 'Enter' || event.key === ' ') && isDisabled(target)) {
			handled();
			return;
		}

		const buttons = ownButtons();
		if (!buttons.length) return;
		const last = buttons.length - 1;
		const current = buttons.indexOf(target as HTMLButtonElement);
		let next: number;
		if (event.key === 'ArrowDown') next = current < 0 || current === last ? 0 : current + 1;
		else if (event.key === 'ArrowUp') {
			if (current === 0 && onExitTop) {
				handled();
				hoverIndex = null;
				onExitTop();
				return;
			}
			next = current <= 0 ? last : current - 1;
		} else if (event.key === 'Home') next = 0;
		else if (event.key === 'End') next = last;
		else return;
		handled();
		hoverIndex = null;
		buttons[next].focus(focusOpts);
	}

	// Decide whether the open submenu should flip to the left edge of its parent.
	// Measured from the parent <li> right edge so the result is stable once flipped.
	$effect(() => {
		if (hoverIndex === null || !submenuEl) return;
		const parent = submenuEl.parentElement;
		if (!parent) return;
		const parentRect = parent.getBoundingClientRect();
		const width = submenuEl.offsetWidth;
		flipLeft = parentRect.right + width > window.innerWidth - 4;
	});
</script>

<div class="pui-ctxmenu-list" style={depth === 0 && minWidth ? `min-width: ${minWidth};` : ''}>
	{@render header?.()}
	<ul
		class="pui-ctxmenu-items"
		role="menu"
		tabindex="-1"
		{id}
		aria-label={label}
		aria-labelledby={labelledby}
		bind:this={listEl}
		onkeydown={onKey}
	>
		{#each items as item, i (i)}
			{#if item.separator}
				<li class="pui-ctxmenu-sep" role="separator"></li>
			{:else}
				{@const reasonId =
					item.disabled && item.disabledReason ? `pui-ctxmenu-${uid}-reason-${i}` : undefined}
				{@const keyShortcut = toKeyShortcut(item.shortcut)}
				{@const submenuOpen = !!item.children?.length && hoverIndex === i}
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<li
					class="pui-ctxmenu-li"
					role="none"
					onmouseenter={() => onItemEnter(i, item)}
					onmouseleave={() => {
						if (reasonHover === i) reasonHover = null;
					}}
				>
					<button
						type="button"
						role="menuitem"
						class="pui-ctxmenu-item"
						class:danger={item.danger}
						class:active={activeIndex === i}
						tabindex="-1"
						id={itemId(i)}
						bind:this={buttonEls[i]}
						aria-haspopup={item.children?.length ? 'menu' : undefined}
						aria-expanded={item.children?.length ? submenuOpen : undefined}
						aria-controls={submenuOpen ? submenuId(i) : undefined}
						aria-keyshortcuts={keyShortcut}
						aria-disabled={item.disabled ? 'true' : undefined}
						aria-describedby={reasonId}
						onclick={() => handleClick(item, i)}
						onfocus={() => (reasonFocus = i)}
						onblur={() => {
							if (reasonFocus === i) reasonFocus = null;
						}}
					>
						<span class="pui-ctxmenu-ico">
							{#if item.icon}<Icon svg={item.icon} size="1rem" />{/if}
						</span>
						<span class="pui-ctxmenu-label">{item.label}</span>
						{#if item.shortcut}
							<!-- Exposed as aria-keyshortcuts when it parses, so it isn't read as part of the name -->
							<span class="pui-ctxmenu-shortcut" aria-hidden={keyShortcut ? 'true' : undefined}>
								{item.shortcut}
							</span>
						{/if}
						{#if item.children?.length}
							<span class="pui-ctxmenu-caret"><Icon svg={iconChevronRight} size="0.875rem" /></span>
						{/if}
					</button>
					{#if reasonId}
						<span id={reasonId} class="pui-ctxmenu-sr">{item.disabledReason}</span>
					{/if}

					{#if submenuOpen}
						<div class="pui-ctxmenu-submenu" class:flip-left={flipLeft} bind:this={submenuEl}>
							<Self
								id={submenuId(i)}
								labelledby={itemId(i)}
								items={item.children ?? []}
								{onSelect}
								depth={depth + 1}
								onBack={() => closeSubmenu(i)}
							/>
						</div>
					{/if}
				</li>
			{/if}
		{:else}
			{#if emptyText}
				<!-- Visual only: the host announces it (ContextMenu's status region). Text that isn't
				     a menu item doesn't belong inside role=menu. -->
				<li class="pui-ctxmenu-empty" aria-hidden="true">{emptyText}</li>
			{/if}
		{/each}
	</ul>

	{#if reasonIndex !== null}
		{@const index = reasonIndex}
		<!-- Visual copy of the reason; screen readers get it from aria-describedby. -->
		<div
			class="pui-ctxmenu-reason"
			aria-hidden="true"
			use:floating={{ anchor: () => buttonEls[index], placement: 'right', offset: 8 }}
		>
			{items[index]?.disabledReason}
		</div>
	{/if}
</div>

<style>
	.pui-ctxmenu-list {
		padding: 0.25rem;
		background: var(--paper-body-bg, #fff);
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
		color: var(--text-color);
		font-size: 0.875rem;
		user-select: none;
	}

	.pui-ctxmenu-items {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.pui-ctxmenu-items:focus {
		outline: none;
	}

	.pui-ctxmenu-li {
		position: relative;
	}

	.pui-ctxmenu-item {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		padding: 0.375rem 0.6rem;
		background: none;
		border: 0;
		border-radius: var(--ui-radius-sm);
		color: inherit;
		font: inherit;
		text-align: left;
		white-space: nowrap;
		cursor: pointer;
	}

	.pui-ctxmenu-item:hover:not([aria-disabled='true']),
	.pui-ctxmenu-item:focus-visible,
	.pui-ctxmenu-item.active {
		background: rgba(var(--ui-primary-rgbc), 0.1);
		outline: none;
	}

	:global(.dark) .pui-ctxmenu-item:hover:not([aria-disabled='true']),
	:global(.dark) .pui-ctxmenu-item:focus-visible,
	:global(.dark) .pui-ctxmenu-item.active {
		background: rgba(var(--ui-primary-rgbc), 0.28);
	}

	.pui-ctxmenu-item[aria-disabled='true'] {
		cursor: default;
	}

	/* Dim the content, not the row, so the focus highlight stays visible on a disabled item */
	.pui-ctxmenu-item[aria-disabled='true'] > * {
		opacity: 0.45;
	}

	.pui-ctxmenu-item.danger {
		color: var(--danger-text, #e03131);
	}

	.pui-ctxmenu-item.danger:hover:not([aria-disabled='true']) {
		background: var(--danger-bg-subtle, rgba(224, 49, 49, 0.12));
	}

	.pui-ctxmenu-ico {
		display: inline-flex;
		width: 1rem;
		flex-shrink: 0;
	}

	.pui-ctxmenu-label {
		flex: 1;
	}

	.pui-ctxmenu-shortcut {
		padding-left: 1.25rem;
		font-size: 0.75rem;
		color: var(--label-color, #888);
	}

	.pui-ctxmenu-caret {
		display: inline-flex;
		margin-left: auto;
		opacity: 0.7;
	}

	.pui-ctxmenu-sep {
		height: 1px;
		margin: 0.25rem 0.3rem;
		background: var(--border-color);
	}

	.pui-ctxmenu-empty {
		padding: 0.375rem 0.6rem;
		color: var(--label-color, #888);
	}

	.pui-ctxmenu-sr {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
		border: 0;
	}

	/* Position and top-layer promotion come from use:floating */
	.pui-ctxmenu-reason {
		max-width: 16rem;
		padding: 0.375rem 0.5rem;
		background: var(--paper-body-bg, #fff);
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius-sm);
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
		color: var(--text-color);
		font-size: 0.75rem;
		line-height: 1.3;
		white-space: normal;
		pointer-events: none;
	}

	.pui-ctxmenu-submenu {
		position: absolute;
		top: -0.25rem;
		left: 100%;
		z-index: 1;
		padding-left: 2px;
	}

	.pui-ctxmenu-submenu.flip-left {
		left: auto;
		right: 100%;
		padding-left: 0;
		padding-right: 2px;
	}
</style>
