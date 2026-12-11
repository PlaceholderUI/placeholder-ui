<script lang="ts" module>
	import type { FloatingPlacement } from '#lib/util/Floating.js';

	export interface ContextMenuItem {
		/** Text label. Omit when `separator` is set. */
		label?: string;
		/** Optional leading icon (raw SVG string, e.g. `iconEdit`). */
		icon?: string;
		/** Invoked when the item is clicked. Ignored for separators/parents. */
		action?: () => void;
		/**
		 * Dimmed and inert, but still reachable with the arrow keys (`aria-disabled`), so
		 * `disabledReason` can be read.
		 */
		disabled?: boolean;
		/** Why the item is disabled. Shown beside it on hover/focus and read as its description. */
		disabledReason?: string;
		/** Render in the destructive/danger colour. */
		danger?: boolean;
		/** Render a divider instead of a clickable row. */
		separator?: boolean;
		/**
		 * Right-aligned shortcut hint (e.g. `⌘C`, `Ctrl+Shift+K`, `Del`). It does not bind the key.
		 * When it can be read as a key combination it is exposed as the item's `aria-keyshortcuts`
		 * (`Meta+C`) instead of being read as part of the item's name.
		 */
		shortcut?: string;
		/** Nested submenu items — opens on hover, click, Enter/Space or ArrowRight. */
		children?: ContextMenuItem[];
	}

	export interface ContextMenuProps {
		/** Whether the menu is open (bindable). */
		open?: boolean;
		/** Viewport X coordinate to anchor at (usually `event.clientX`). Ignored with `anchor`. */
		x?: number;
		/** Viewport Y coordinate to anchor at (usually `event.clientY`). Ignored with `anchor`. */
		y?: number;
		/**
		 * Element to open the menu from, such as a menu button. The menu is positioned against
		 * it, focus goes back to it on close, and its `aria-expanded` / `aria-controls` /
		 * `aria-haspopup` are kept in sync. Presses on it don't count as outside clicks, so its
		 * own click handler can toggle `open`.
		 */
		anchor?: HTMLElement | null;
		/** Where the menu sits relative to `anchor`. Default `bottom-start`. */
		placement?: FloatingPlacement;
		/** The items to display. */
		items?: ContextMenuItem[];
		/** Minimum width of the (top-level) menu. */
		minWidth?: string;
		/** Show a search field that filters the items, including nested ones. */
		searchable?: boolean;
		/** Placeholder and accessible name of the search field. */
		searchPlaceholder?: string;
		/** Shown when the search matches nothing, and announced to screen readers. */
		noResultsText?: string;
		/**
		 * Announced to screen readers when the search matches something. Default
		 * `1 result` / `N results`.
		 */
		resultsText?: (count: number) => string;
		/**
		 * Accessible name of the menu. Without it, a menu with an `anchor` is named by the anchor
		 * (through its id, which is added if it has none); a menu opened at `x`/`y` has no name,
		 * so pass one there (e.g. `Actions for report.pdf`).
		 */
		label?: string;
		/** Additional CSS classes on the menu container. */
		class?: string;
		/** Fires whenever the menu closes (dismissed or item chosen). */
		onClose?: () => void;
	}

	/**
	 * Items whose label contains `query`. Matches inside a submenu are lifted to the top level
	 * and labelled with their path (`New › Folder`); a matching parent keeps its whole submenu.
	 */
	function searchItems(items: ContextMenuItem[], query: string, path = ''): ContextMenuItem[] {
		const out: ContextMenuItem[] = [];
		for (const item of items) {
			if (item.separator || !item.label) continue;
			const label = path ? `${path} › ${item.label}` : item.label;
			if (item.label.toLowerCase().includes(query)) {
				out.push(path ? { ...item, label } : item);
			} else if (item.children?.length) {
				out.push(...searchItems(item.children, query, label));
			}
		}
		return out;
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import ContextMenuList from './ContextMenuList.svelte';
	import { floating, topLayer } from '#lib/util/Floating.js';
	import { dismissable, manageFocus, syncTriggerAria } from '#lib/util/Popup.js';

	let {
		open = $bindable(false),
		x = 0,
		y = 0,
		anchor = null,
		placement = 'bottom-start',
		items = [],
		minWidth = '11.25rem',
		searchable = false,
		searchPlaceholder = 'Search…',
		noResultsText = 'No matches',
		resultsText = (count: number) => (count === 1 ? '1 result' : `${count} results`),
		label,
		class: classes = '',
		onClose
	}: ContextMenuProps = $props();

	const uid = $props.id();
	const menuId = `pui-ctxmenu-${uid}`;

	let menuEl = $state<HTMLElement | null>(null);
	let searchEl = $state<HTMLInputElement | null>(null);
	let posX = $state(0);
	let posY = $state(0);
	let placed = $state(false);
	let query = $state('');
	let searchFocused = $state(false);

	let filtering = $derived(searchable && query.trim() !== '');

	let visibleItems = $derived.by(() => {
		const q = query.trim().toLowerCase();
		return searchable && q ? searchItems(items, q) : items;
	});

	/** The item Enter in the search field chooses: the first enabled leaf among the matches. */
	let enterIndex = $derived(
		filtering
			? visibleItems.findIndex((i) => !i.disabled && !i.separator && !i.children?.length)
			: -1
	);

	/** Highlighted (and set as the search field's active descendant) while the field has focus. */
	let activeIndex = $derived(searchFocused && enterIndex >= 0 ? enterIndex : null);

	/** Read out by the visually hidden status region next to the search field. */
	let statusText = $derived(
		filtering ? (visibleItems.length ? resultsText(visibleItems.length) : noResultsText) : ''
	);

	// The anchor names the menu (aria-labelledby). Give it an id while open if it has none.
	let anchorId = $state<string | undefined>(undefined);
	$effect(() => {
		if (!open || !anchor) return;
		const node = anchor;
		if (node.id) {
			anchorId = node.id;
			return () => (anchorId = undefined);
		}
		node.id = `${menuId}-anchor`;
		anchorId = node.id;
		return () => {
			if (node.id === `${menuId}-anchor`) node.removeAttribute('id');
			anchorId = undefined;
		};
	});

	function close() {
		if (!open) return;
		open = false;
		onClose?.();
	}

	function handleSelect(item: ContextMenuItem) {
		item.action?.();
		close();
	}

	/** Top-level item buttons, in order. */
	function topItems(): HTMLButtonElement[] {
		const list = menuEl?.querySelector('[role="menu"]');
		if (!list) return [];
		return Array.from(list.children)
			.map((li) => li.querySelector<HTMLButtonElement>('[role="menuitem"]'))
			.filter((b): b is HTMLButtonElement => !!b);
	}

	function firstItem(): HTMLButtonElement | undefined {
		const buttons = topItems();
		return buttons.find((b) => b.getAttribute('aria-disabled') !== 'true') ?? buttons[0];
	}

	function onSearchKey(event: KeyboardEvent) {
		if (event.key === 'Escape' && query) {
			// First Escape clears the search; the next one closes the menu.
			event.preventDefault();
			event.stopPropagation();
			query = '';
		} else if (event.key === 'ArrowDown') {
			event.preventDefault();
			topItems()[0]?.focus({ preventScroll: true });
		} else if (event.key === 'Enter') {
			// Chooses the highlighted first match (only while a search is typed).
			event.preventDefault();
			const first = visibleItems[enterIndex];
			if (enterIndex >= 0 && first) handleSelect(first);
		}
	}

	$effect(() => {
		if (!open) query = '';
	});

	// Clamp a coordinate-anchored menu into the viewport once it's measured. Hidden until
	// placed to avoid a flash. An element-anchored menu is placed by use:floating.
	$effect(() => {
		if (!open) {
			placed = false;
			return;
		}
		if (!menuEl) return;
		if (anchor) {
			placed = true;
			return;
		}
		const anchorX = x;
		const anchorY = y;
		const rect = menuEl.getBoundingClientRect();
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		let nx = anchorX;
		let ny = anchorY;
		if (nx + rect.width > vw - 8) nx = Math.max(8, vw - rect.width - 8);
		if (ny + rect.height > vh - 8) ny = Math.max(8, vh - rect.height - 8);
		posX = nx;
		posY = ny;
		placed = true;
	});

	// Move focus into the menu once it is visible (hidden elements can't take focus), and hand it
	// back to the anchor — or whatever had it before — when the menu closes. Keyed on `placed`
	// rather than x/y so repositioning an open menu doesn't yank focus back to the first item.
	$effect(() => {
		if (!open || !placed || !menuEl) return;
		const node = menuEl;
		const returnEl = untrack(() => anchor);
		return manageFocus(node, {
			returnTo: returnEl ? () => returnEl : undefined,
			initialFocus: () => (searchable ? searchEl : null) ?? firstItem()
		});
	});

	// Keep the anchor's ARIA state in step with the menu.
	$effect(() => {
		if (!anchor) return;
		return syncTriggerAria(anchor, { expanded: open, controls: menuId, haspopup: 'menu' });
	});

	// A coordinate-anchored menu can't follow what it was opened over, so scrolling or resizing
	// closes it. An element-anchored menu follows its anchor instead.
	$effect(() => {
		if (!open || anchor) return;
		const onScroll = (e: Event) => {
			if (!menuEl || !menuEl.contains(e.target as Node)) close();
		};
		const onResize = () => close();
		window.addEventListener('scroll', onScroll, true);
		window.addEventListener('resize', onResize);
		return () => {
			window.removeEventListener('scroll', onScroll, true);
			window.removeEventListener('resize', onResize);
		};
	});

	function onMenuKey(e: KeyboardEvent) {
		// Let Tab proceed: focus is restored to the trigger first, so Tab moves on from there.
		if (e.key === 'Tab') close();
	}
</script>

{#snippet menuContent()}
	<ContextMenuList
		id={menuId}
		label={label || undefined}
		labelledby={label ? undefined : anchorId}
		{activeIndex}
		items={visibleItems}
		onSelect={handleSelect}
		{minWidth}
		depth={0}
		header={searchable ? searchField : undefined}
		emptyText={searchable && query.trim() ? noResultsText : ''}
		onExitTop={searchable ? () => searchEl?.focus({ preventScroll: true }) : undefined}
	/>
{/snippet}

{#snippet searchField()}
	<div class="pui-ctxmenu-search">
		<input
			bind:this={searchEl}
			bind:value={query}
			type="text"
			autocomplete="off"
			spellcheck="false"
			placeholder={searchPlaceholder}
			aria-label={searchPlaceholder}
			aria-controls={menuId}
			aria-activedescendant={activeIndex !== null ? `${menuId}-item-${activeIndex}` : undefined}
			onkeydown={onSearchKey}
			onfocus={() => (searchFocused = true)}
			onblur={() => (searchFocused = false)}
		/>
		<div class="sr-only" role="status">{statusText}</div>
	</div>
{/snippet}

{#if open}
	<!-- Promoted to the top layer so overflow/transform ancestors cannot clip it. Unlike a
	     body portal, the menu stays inside its subtree, so it remains usable inside a
	     modal Dialog (everything outside an open modal is inert). -->
	{#if anchor}
		{@const anchorEl = anchor}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			bind:this={menuEl}
			class="pui-ctxmenu anchored {classes}"
			use:floating={{ anchor: () => anchorEl, placement, offset: 4 }}
			use:dismissable={{ onDismiss: close, ignore: () => [anchorEl] }}
			onkeydown={onMenuKey}
			oncontextmenu={(e) => e.preventDefault()}
		>
			{@render menuContent()}
		</div>
	{:else}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			use:topLayer
			use:dismissable={{ onDismiss: close }}
			bind:this={menuEl}
			class="pui-ctxmenu {classes}"
			style="left: {posX}px; top: {posY}px; visibility: {placed ? 'visible' : 'hidden'};"
			onkeydown={onMenuKey}
			oncontextmenu={(e) => e.preventDefault()}
		>
			{@render menuContent()}
		</div>
	{/if}
{/if}

<style>
	.pui-ctxmenu {
		position: fixed;
		z-index: 2000;
	}

	.pui-ctxmenu-search {
		padding: 0.125rem 0.125rem 0.25rem;
		margin-bottom: 0.25rem;
		border-bottom: 1px solid var(--border-color);
	}

	.pui-ctxmenu-search input {
		width: 100%;
		padding: 0.3125rem 0.5rem;
		background: var(--input-bg);
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius-sm);
		color: var(--text-color);
		font: inherit;
		user-select: text;
	}

	.pui-ctxmenu-search input:focus {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: -1px;
	}
</style>
