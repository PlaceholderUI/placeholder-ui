<script lang="ts" module>
	import type {
		ContextMenuItem,
		ContextMenuItemAttributes,
		ContextMenuItemSnippet
	} from './ContextMenu.svelte';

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

	/** How long a type-ahead buffer lasts after the last key (ms). */
	const TYPEAHEAD_MS = 500;
	/** How long the pointer may travel towards an open submenu before a sibling row takes over (ms). */
	const GRACE_MS = 400;

	type Point = [number, number];

	/** Whether `p` lies inside the triangle `a`, `b`, `c` (edges included). */
	function inTriangle(p: Point, a: Point, b: Point, c: Point): boolean {
		const cross = (o: Point, u: Point, v: Point) =>
			(u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]);
		const d1 = cross(p, a, b);
		const d2 = cross(p, b, c);
		const d3 = cross(p, c, a);
		const negative = d1 < 0 || d2 < 0 || d3 < 0;
		const positive = d1 > 0 || d2 > 0 || d3 > 0;
		return !(negative && positive);
	}

	/** Consecutive items sharing a `group` render together under one heading. */
	interface Segment {
		group: string | undefined;
		entries: { item: ContextMenuItem; index: number }[];
	}

	function toSegments(items: ContextMenuItem[]): Segment[] {
		const out: Segment[] = [];
		items.forEach((item, index) => {
			const group = item.separator ? undefined : item.group || undefined;
			const last = out[out.length - 1];
			if (last && last.group === group) last.entries.push({ item, index });
			else out.push({ group, entries: [{ item, index }] });
		});
		return out;
	}

	/** Text shown beside an item and read as its description. */
	export function describeItem(item: ContextMenuItem): string | undefined {
		return (item.disabled ? item.disabledReason || item.hint : item.hint) || undefined;
	}
</script>

<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { tick, type Snippet } from 'svelte';
	import { createAttachmentKey } from 'svelte/attachments';
	import Icon from '#lib/icon/Icon.svelte';
	import { iconChevronRight } from '#lib/icon/index.js';
	import { floating } from '#lib/util/Floating.js';
	import Self from './ContextMenuList.svelte';

	interface Props {
		items: ContextMenuItem[];
		/** Bubbles a chosen (leaf) item up to the root ContextMenu, with the click or key event. */
		onSelect: (item: ContextMenuItem, event: Event) => void;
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
		/** Renders each row in place of the built-in one. */
		itemSnippet?: ContextMenuItemSnippet;
		/** Preferred side for submenus. They switch sides only when there is no room. */
		submenuPlacement?: 'right' | 'left';
		/** Leave disabled items without a reason or hint out of keyboard and pointer focus. */
		skipDisabled?: boolean;
		/**
		 * Receives printable characters typed on an item. Return true to take them (the search
		 * field does); otherwise they move focus by type-ahead.
		 */
		onType?: (char: string) => boolean;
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
		activeIndex = null,
		itemSnippet,
		submenuPlacement = 'right',
		skipDisabled = false,
		onType
	}: Props = $props();

	const uid = $props.id();
	const rowKey = createAttachmentKey();

	/** Prefix for item and submenu ids; also marks this level's own items (`data-pui-menu`). */
	let listId = $derived(id || `pui-ctxmenu-${uid}`);
	const itemId = (i: number) => `${listId}-item-${i}`;
	const submenuId = (i: number) => `${listId}-item-${i}-menu`;
	const descId = (i: number) => `${listId}-item-${i}-desc`;

	let segments = $derived(toSegments(items));

	let listEl = $state<HTMLUListElement | null>(null);
	let buttonEls = $state<(HTMLElement | undefined)[]>([]);

	// Only one submenu per list can be open at a time.
	let hoverIndex = $state<number | null>(null);
	let submenuEl = $state<HTMLElement | null>(null);
	/** Measured side of the open submenu; until measured, the preferred side. */
	let flipLeft = $state<boolean | null>(null);
	let submenuLeft = $derived(flipLeft ?? submenuPlacement === 'left');

	// An item's hint (or disabled reason) shows beside it while hovered or focused.
	let hintHover = $state<number | null>(null);
	let focusIndex = $state<number | null>(null);
	let hintIndex = $derived.by(() => {
		const i = hintHover ?? focusIndex;
		return i !== null && items[i] && describeItem(items[i]) ? i : null;
	});

	const focusOpts = { preventScroll: true };

	const hasSubmenu = (item: ContextMenuItem | undefined) => !!item?.children?.length;

	/** Disabled items without a reason or hint, when `skipDisabled` leaves them out. */
	const isSkipped = (item: ContextMenuItem | undefined) =>
		!!item && skipDisabled && !!item.disabled && !describeItem(item);

	const indexOf = (el: Element | null | undefined) => Number((el as HTMLElement)?.dataset?.index);

	/** This list's own items (not those of an open submenu) that keyboard focus visits, in order. */
	function ownButtons(): HTMLElement[] {
		if (!listEl) return [];
		return Array.from(listEl.querySelectorAll<HTMLElement>(`[data-pui-menu="${listId}"]`)).filter(
			(el) => !isSkipped(items[indexOf(el)])
		);
	}

	// --- Pointer: submenus open on hover, with a grace area towards an open submenu ---------------

	/** Triangle from where the pointer left the open submenu's row to the submenu's near edge. */
	let grace: { triangle: [Point, Point, Point]; until: number } | null = null;
	let pending: { index: number; timer: ReturnType<typeof setTimeout> } | null = null;

	function clearPending() {
		if (pending) clearTimeout(pending.timer);
		pending = null;
	}

	function inGrace(event: MouseEvent): boolean {
		if (!grace || performance.now() > grace.until) return false;
		return inTriangle([event.clientX, event.clientY], ...grace.triangle);
	}

	function onRowLeave(i: number, event: MouseEvent) {
		if (hintHover === i) hintHover = null;
		if (pending?.index === i) clearPending();
		if (i !== hoverIndex || !submenuEl) return;
		// The submenu sits inside this row's <li>, so leaving the row means leaving both.
		const sub = submenuEl.getBoundingClientRect();
		const x = event.clientX;
		const y = event.clientY;
		const toRight = sub.left + sub.width / 2 > x;
		const edge = toRight ? sub.left : sub.right;
		// Start a little behind the exit point so a pointer heading straight across counts.
		const origin: Point = [x + (toRight ? -4 : 4), y];
		grace = {
			triangle: [origin, [edge, sub.top - 4], [edge, sub.bottom + 4]],
			until: performance.now() + GRACE_MS
		};
	}

	function onRowEnter(i: number, event: MouseEvent) {
		if (i === hoverIndex) {
			// Back on the open submenu's row (or into the submenu itself).
			clearPending();
			grace = null;
		} else if (hoverIndex !== null && inGrace(event)) {
			// Heading for the open submenu across this row: switch only if the pointer stops here
			// or leaves the grace area.
			clearPending();
			pending = {
				index: i,
				timer: setTimeout(() => {
					pending = null;
					grace = null;
					enterRow(i);
				}, GRACE_MS)
			};
			return;
		}
		enterRow(i);
	}

	function onRowMove(i: number, event: MouseEvent) {
		if (pending?.index === i && !inGrace(event)) {
			clearPending();
			grace = null;
			enterRow(i);
		}
	}

	function enterRow(i: number) {
		if (hoverIndex === i) return focusRow(i);
		const item = items[i];
		hoverIndex = hasSubmenu(item) && !item.disabled ? i : null;
		hintHover = i;
		focusRow(i);
	}

	/**
	 * Keep focus with the pointer so a submenu closing under it never drops focus to <body>.
	 * Disabled rows stay focusable (aria-disabled), unless `skipDisabled` leaves them out.
	 */
	function focusRow(i: number) {
		const el = isSkipped(items[i]) ? listEl : (buttonEls[i] ?? listEl);
		if (el && document.activeElement !== el) el.focus(focusOpts);
	}

	$effect(() => () => clearPending());

	// --- Submenus -----------------------------------------------------------------------------

	async function openSubmenu(i: number) {
		clearPending();
		hoverIndex = i;
		await tick();
		const own = submenuEl?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [];
		const first =
			Array.from(own).find((el) => el.getAttribute('aria-disabled') !== 'true') ?? own[0];
		(first ?? submenuEl?.querySelector<HTMLElement>('[role="menu"]'))?.focus(focusOpts);
	}

	function closeSubmenu(i: number) {
		hoverIndex = null;
		buttonEls[i]?.focus(focusOpts);
	}

	function handleClick(item: ContextMenuItem, i: number, event: Event) {
		if (item.disabled || item.separator) return;
		if (hasSubmenu(item)) {
			void openSubmenu(i);
			return;
		}
		onSelect(item, event);
	}

	// --- Keyboard -----------------------------------------------------------------------------

	let typed = '';
	let typedTimer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(typedTimer));

	/**
	 * Type-ahead (WAI-ARIA menu pattern): move to the next item whose label starts with the typed
	 * characters. Repeating one character cycles through the items starting with it.
	 */
	function typeahead(char: string, buttons: HTMLElement[], current: number): HTMLElement | null {
		clearTimeout(typedTimer);
		typed += char.toLowerCase();
		typedTimer = setTimeout(() => (typed = ''), TYPEAHEAD_MS);
		const repeated = [...typed].every((c) => c === typed[0]);
		const search = repeated ? typed[0] : typed;
		// A new search starts after the current item; a longer one may still match the current one.
		const start = typed.length === 1 || repeated ? current + 1 : Math.max(current, 0);
		for (let k = 0; k < buttons.length; k++) {
			const button = buttons[(start + k) % buttons.length];
			const text = items[indexOf(button)]?.label?.trim().toLowerCase() ?? '';
			if (text.startsWith(search)) return button;
		}
		return null;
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

		const row = target.closest<HTMLElement>(`[data-pui-menu="${listId}"]`);
		const index = row ? indexOf(row) : -1;
		const item = items[index];

		// Printable characters: into the search field, or type-ahead.
		const printable = event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
		if (printable && (event.key !== ' ' || typed)) {
			if (event.key !== ' ' && onType?.(event.key)) {
				handled();
				return;
			}
			handled();
			const next = typeahead(event.key, ownButtons(), ownButtons().indexOf(row as HTMLElement));
			if (next) {
				hoverIndex = null;
				next.focus(focusOpts);
			}
			return;
		}

		if (event.key === 'ArrowRight') {
			if (!hasSubmenu(item) || item.disabled) return;
			handled();
			void openSubmenu(index);
			return;
		}
		if ((event.key === 'ArrowLeft' || event.key === 'Escape') && onBack) {
			handled();
			onBack();
			return;
		}
		if (event.key === 'Enter' || event.key === ' ') {
			if (!item) return;
			// Disabled items do nothing (block the native click of a <button>). A custom row that
			// is not a <button> is activated here.
			if (item.disabled) handled();
			else if (!(row instanceof HTMLButtonElement)) {
				handled();
				handleClick(item, index, event);
			}
			return;
		}

		const buttons = ownButtons();
		if (!buttons.length) return;
		const last = buttons.length - 1;
		const current = buttons.indexOf(row as HTMLElement);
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

	// Decide which side of its parent row the open submenu sits on: the preferred side, unless
	// it would leave the viewport there. Measured from the parent <li> so the result is stable.
	$effect(() => {
		if (hoverIndex === null || !submenuEl) {
			flipLeft = null;
			return;
		}
		const parent = submenuEl.parentElement;
		if (!parent) return;
		const rect = parent.getBoundingClientRect();
		const width = submenuEl.offsetWidth;
		const fitsRight = rect.right + width <= document.documentElement.clientWidth - 4;
		const fitsLeft = rect.left - width >= 4;
		flipLeft = submenuPlacement === 'left' ? fitsLeft || !fitsRight : !fitsRight;
	});

	// --- Rows ---------------------------------------------------------------------------------

	function rowProps(
		item: ContextMenuItem,
		i: number,
		submenuOpen: boolean
	): ContextMenuItemAttributes {
		const children = hasSubmenu(item);
		const keyShortcut = toKeyShortcut(item.shortcut);
		const classes = ['pui-ctxmenu-item'];
		if (item.danger) classes.push('danger');
		if (activeIndex === i) classes.push('active');
		if (item.class) classes.push(item.class);
		return {
			type: 'button',
			role: 'menuitem',
			id: itemId(i),
			tabindex: -1,
			class: classes.join(' '),
			'data-pui-menu': listId,
			'data-index': i,
			'aria-haspopup': children ? 'menu' : undefined,
			'aria-expanded': children ? submenuOpen : undefined,
			'aria-controls': submenuOpen ? submenuId(i) : undefined,
			'aria-keyshortcuts': keyShortcut,
			'aria-disabled': item.disabled ? 'true' : undefined,
			'aria-describedby': describeItem(item) ? descId(i) : undefined,
			onclick: (event: MouseEvent) => handleClick(item, i, event),
			onfocus: () => (focusIndex = i),
			onblur: () => {
				if (focusIndex === i) focusIndex = null;
			},
			[rowKey]: (node: HTMLElement) => {
				buttonEls[i] = node;
				return () => {
					if (buttonEls[i] === node) buttonEls[i] = undefined;
				};
			}
		};
	}
</script>

{#snippet row(item: ContextMenuItem, i: number)}
	{#if item.separator}
		<li class="pui-ctxmenu-sep" role="separator"></li>
	{:else}
		{const description = $derived(describeItem(item))}
		{const keyShortcut = $derived(toKeyShortcut(item.shortcut))}
		{const submenuOpen = $derived(hasSubmenu(item) && hoverIndex === i)}
		{const props = $derived(rowProps(item, i, submenuOpen))}
		{#snippet content()}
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
			{#if hasSubmenu(item)}
				<span class="pui-ctxmenu-caret"><Icon svg={iconChevronRight} size="0.875rem" /></span>
			{/if}
		{/snippet}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<!-- svelte-ignore a11y_mouse_events_have_key_events -->
		<li
			class="pui-ctxmenu-li"
			role="none"
			onmouseenter={(e) => onRowEnter(i, e)}
			onmouseleave={(e) => onRowLeave(i, e)}
			onmousemove={(e) => onRowMove(i, e)}
		>
			{#if itemSnippet}
				{@render itemSnippet({
					item,
					props,
					state: {
						active: activeIndex === i || focusIndex === i,
						focused: focusIndex === i,
						disabled: !!item.disabled,
						hasSubmenu: hasSubmenu(item),
						submenuOpen,
						depth
					},
					content
				})}
			{:else}
				<button {...props}>{@render content()}</button>
			{/if}
			{#if description}
				<span id={descId(i)} class="pui-ctxmenu-sr">{description}</span>
			{/if}

			{#if submenuOpen}
				<div class={['pui-ctxmenu-submenu', { 'flip-left': submenuLeft }]} bind:this={submenuEl}>
					<Self
						id={submenuId(i)}
						labelledby={itemId(i)}
						items={item.children ?? []}
						{onSelect}
						depth={depth + 1}
						onBack={() => closeSubmenu(i)}
						{itemSnippet}
						{submenuPlacement}
						{skipDisabled}
						{onType}
					/>
				</div>
			{/if}
		</li>
	{/if}
{/snippet}

<div class="pui-ctxmenu-list" style={depth === 0 && minWidth ? `min-width: ${minWidth};` : ''}>
	{@render header?.()}
	<ul
		class="pui-ctxmenu-items"
		role="menu"
		tabindex="-1"
		id={listId}
		aria-label={label}
		aria-labelledby={labelledby}
		bind:this={listEl}
		onkeydown={onKey}
	>
		{#each segments as segment (segment.entries[0].index)}
			{#if segment.group}
				<li class="pui-ctxmenu-group" role="none">
					<!-- The group is named by aria-label; the visible heading is not read twice -->
					<div class="pui-ctxmenu-heading" aria-hidden="true">{segment.group}</div>
					<ul class="pui-ctxmenu-items" role="group" aria-label={segment.group}>
						{#each segment.entries as entry (entry.index)}
							{@render row(entry.item, entry.index)}
						{/each}
					</ul>
				</li>
			{:else}
				{#each segment.entries as entry (entry.index)}
					{@render row(entry.item, entry.index)}
				{/each}
			{/if}
		{:else}
			{#if emptyText}
				<!-- Visual only: the host announces it (ContextMenu's status region). Text that isn't
				     a menu item doesn't belong inside role=menu. -->
				<li class="pui-ctxmenu-empty" aria-hidden="true">{emptyText}</li>
			{/if}
		{/each}
	</ul>

	{#if hintIndex !== null}
		{const index = $derived(hintIndex)}
		<!-- Visual copy of the hint; screen readers get it from aria-describedby. -->
		<div
			class="pui-ctxmenu-reason"
			aria-hidden="true"
			{@attach fromAction(
				floating,
				() => ({ anchor: () => buttonEls[index], placement: 'right', offset: 8 }) as const
			)}
		>
			{describeItem(items[index])}
		</div>
	{/if}
</div>

<style>
	/*
	 * Styling hooks (set on the menu's `class`, or any ancestor):
	 * --menu-padding, --menu-shadow, --menu-font-size, --menu-max-width,
	 * --menu-item-padding, --menu-item-white-space (`normal` lets long labels wrap).
	 * Row styles are global under the list so rows rendered by an `item` snippet get them too.
	 */
	.pui-ctxmenu-list {
		padding: var(--menu-padding, 0.25rem);
		max-width: var(--menu-max-width, none);
		background: var(--paper-body-bg, #fff);
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		box-shadow: var(--menu-shadow, 0 8px 24px rgba(0, 0, 0, 0.18));
		color: var(--text-color);
		font-size: var(--menu-font-size, 0.875rem);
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

	.pui-ctxmenu-group + .pui-ctxmenu-group,
	.pui-ctxmenu-li + .pui-ctxmenu-group {
		margin-top: 0.25rem;
	}

	.pui-ctxmenu-heading {
		padding: 0.375rem 0.6rem 0.25rem;
		color: var(--label-color, #888);
		font-size: 0.75rem;
		font-weight: 600;
	}

	.pui-ctxmenu-list :global(.pui-ctxmenu-item) {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		padding: var(--menu-item-padding, 0.375rem 0.6rem);
		background: none;
		border: 0;
		border-radius: var(--ui-radius-sm);
		color: inherit;
		font: inherit;
		text-align: left;
		white-space: var(--menu-item-white-space, nowrap);
		cursor: pointer;
	}

	.pui-ctxmenu-list :global(.pui-ctxmenu-item:hover:not([aria-disabled='true'])),
	.pui-ctxmenu-list :global(.pui-ctxmenu-item:focus-visible),
	.pui-ctxmenu-list :global(.pui-ctxmenu-item.active) {
		background: rgba(var(--ui-primary-rgbc), 0.1);
		outline: none;
	}

	:global(.dark) .pui-ctxmenu-list :global(.pui-ctxmenu-item:hover:not([aria-disabled='true'])),
	:global(.dark) .pui-ctxmenu-list :global(.pui-ctxmenu-item:focus-visible),
	:global(.dark) .pui-ctxmenu-list :global(.pui-ctxmenu-item.active) {
		background: rgba(var(--ui-primary-rgbc), 0.28);
	}

	.pui-ctxmenu-list :global(.pui-ctxmenu-item[aria-disabled='true']) {
		cursor: default;
	}

	/* Dim the content, not the row, so the focus highlight stays visible on a disabled item */
	.pui-ctxmenu-list :global(.pui-ctxmenu-item[aria-disabled='true'] > *) {
		opacity: 0.45;
	}

	.pui-ctxmenu-list :global(.pui-ctxmenu-item.danger) {
		color: var(--danger-text, #e03131);
	}

	.pui-ctxmenu-list :global(.pui-ctxmenu-item.danger:hover:not([aria-disabled='true'])) {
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
		white-space: nowrap;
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
		padding: var(--menu-item-padding, 0.375rem 0.6rem);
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

	/* Position and top-layer promotion come from the floating attachment */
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

	/* max-content: an absolutely placed box would otherwise shrink to its row's width when
	   rows may wrap. --menu-max-width still caps it. */
	.pui-ctxmenu-submenu {
		position: absolute;
		top: calc(-1 * var(--menu-padding, 0.25rem));
		left: 100%;
		z-index: 1;
		width: max-content;
		padding-left: 2px;
	}

	.pui-ctxmenu-submenu.flip-left {
		left: auto;
		right: 100%;
		padding-left: 0;
		padding-right: 2px;
	}
</style>
