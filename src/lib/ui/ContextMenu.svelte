<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { FloatingPadding, FloatingPlacement } from '#lib/util/Floating.js';

	export interface ContextMenuItem {
		/** Text label. Omit when `separator` is set. */
		label?: string;
		/** Optional leading icon (raw SVG string, e.g. `iconEdit`). */
		icon?: string;
		/**
		 * Invoked when the item is chosen. The menu passes the click or key event (a click's
		 * `pointerType` tells a touch tap apart); it is optional so code that calls `action()`
		 * itself keeps working. Return `false` to keep the menu open, for example to show a hint
		 * on a first tap and act on the second. Ignored for separators/parents.
		 */
		action?: (event?: Event) => boolean | void;
		/**
		 * Dimmed and inert, but still reachable with the arrow keys (`aria-disabled`), so
		 * `disabledReason` can be read. See ContextMenu's `skipDisabled`.
		 */
		disabled?: boolean;
		/** Why the item is disabled. Shown beside it on hover/focus and read as its description. */
		disabledReason?: string;
		/**
		 * Hint shown beside the item on hover/focus and read as its description, enabled or not.
		 * On a disabled item, `disabledReason` takes its place.
		 */
		hint?: string;
		/**
		 * Heading of the group the item belongs to. Consecutive items with the same `group`
		 * render inside one `role="group"` named by it, under a visible heading.
		 */
		group?: string;
		/**
		 * Text the search field matches instead of `label`, such as the label plus keywords.
		 * Ignored when ContextMenu's `filter` is set.
		 */
		searchText?: string;
		/** Extra CSS classes on the item's row. */
		class?: string;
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

	/**
	 * Attributes and handlers for a custom row, passed to the `item` snippet. Spread them onto the
	 * element that is the menu item: `<button {...props}>`. They carry its role, id, tabindex,
	 * ARIA state, the default row class, the click/focus handlers and an attachment that
	 * registers the element (focus and hint placement need it).
	 */
	export interface ContextMenuItemAttributes {
		type: 'button';
		role: 'menuitem';
		id: string;
		tabindex: -1;
		/** `pui-ctxmenu-item` plus `danger` / `active` and the item's own `class`. */
		class: string;
		'data-pui-menu': string;
		'data-index': number;
		'aria-haspopup': 'menu' | undefined;
		'aria-expanded': boolean | undefined;
		'aria-controls': string | undefined;
		'aria-keyshortcuts': string | undefined;
		'aria-disabled': 'true' | undefined;
		'aria-describedby': string | undefined;
		onclick: (event: MouseEvent) => void;
		onfocus: (event: FocusEvent) => void;
		onblur: (event: FocusEvent) => void;
		[key: symbol]: Attachment<HTMLElement>;
	}

	/** State of a row, passed to the `item` snippet. */
	export interface ContextMenuItemState {
		/** Focused, or highlighted as the search field's Enter target. */
		active: boolean;
		/** Has keyboard (or pointer-following) focus. */
		focused: boolean;
		disabled: boolean;
		hasSubmenu: boolean;
		submenuOpen: boolean;
		/** 0 for the top level, 1 for a submenu, ... */
		depth: number;
	}

	/** Argument of the `item` snippet. */
	export interface ContextMenuItemContext {
		item: ContextMenuItem;
		props: ContextMenuItemAttributes;
		state: ContextMenuItemState;
		/** The built-in row content (icon, label, shortcut, caret), to render inside a custom row. */
		content: Snippet;
	}

	export type ContextMenuItemSnippet = Snippet<[ContextMenuItemContext]>;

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
		/**
		 * Element the menu is positioned against instead of `anchor`, such as the row or toolbar
		 * containing the button. Focus and ARIA still go to `anchor`.
		 */
		positionAnchor?: HTMLElement | null;
		/** Where the menu sits relative to `positionAnchor` / `anchor`. Default `bottom-start`. */
		placement?: FloatingPlacement;
		/**
		 * Minimum distance in px from the viewport edges: a number, per-side insets
		 * (`{ top: 64 }` below a sticky header) or a function returning either. Default 8.
		 */
		viewportPadding?: FloatingPadding;
		/** Side submenus open on. They switch sides only when there is no room. Default `right`. */
		submenuPlacement?: 'right' | 'left';
		/**
		 * Leave disabled items that have no `disabledReason` or `hint` out of arrow-key,
		 * type-ahead and pointer focus. Disabled items with a reason stay reachable so it can be
		 * read. Default false.
		 */
		skipDisabled?: boolean;
		/** The items to display. */
		items?: ContextMenuItem[];
		/** Minimum width of the (top-level) menu. */
		minWidth?: string;
		/** Show a search field that filters the items, including nested ones. */
		searchable?: boolean;
		/**
		 * Decides whether an item matches the search, in place of the default (the item's
		 * `searchText`, else its label, contains the query, ignoring case). Receives the trimmed
		 * query as typed and, for a nested item, its parent items (outermost first). Called for
		 * nested items too; a matching parent keeps its whole submenu.
		 */
		filter?: (item: ContextMenuItem, query: string, parents: ContextMenuItem[]) => boolean;
		/**
		 * With `searchable`: characters typed while an item has focus go into the search field
		 * instead of moving focus by type-ahead. Default false.
		 */
		typeToSearch?: boolean;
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
		/**
		 * Render each row yourself. Receives the item, the attributes to spread onto the row
		 * element (`ContextMenuItemAttributes`), its state and the built-in row `content`:
		 * `{#snippet item({ item, props, state, content })}<button {...props}>{@render content()}</button>{/snippet}`.
		 * Used for submenu rows too.
		 */
		item?: ContextMenuItemSnippet;
		/**
		 * Called when an item is chosen, before its `action`. Return `false` to cancel: the action
		 * does not run and the menu stays open.
		 */
		onSelect?: (item: ContextMenuItem, event: Event) => boolean | void;
		/**
		 * Additional CSS classes on the menu container. Set the `--menu-*` styling custom
		 * properties there (`--menu-max-width`, `--menu-item-white-space: normal`, ...).
		 */
		class?: string;
		/** Fires whenever the menu closes (dismissed or item chosen). */
		onClose?: () => void;
	}

	type Matcher = (item: ContextMenuItem, parents: ContextMenuItem[]) => boolean;

	/**
	 * Items that `matches`. Matches inside a submenu are lifted to the top level and labelled
	 * with their path (`New › Folder`); a matching parent keeps its whole submenu.
	 */
	function searchItems(
		items: ContextMenuItem[],
		matches: Matcher,
		parents: ContextMenuItem[] = []
	): ContextMenuItem[] {
		const out: ContextMenuItem[] = [];
		for (const item of items) {
			if (item.separator || !item.label) continue;
			if (matches(item, parents)) {
				const path = parents.map((p) => p.label).join(' › ');
				out.push(path ? { ...item, label: `${path} › ${item.label}` } : item);
			} else if (item.children?.length) {
				out.push(...searchItems(item.children, matches, [...parents, item]));
			}
		}
		return out;
	}
</script>

<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { untrack } from 'svelte';
	import ContextMenuList, { describeItem } from './ContextMenuList.svelte';
	import { floating, resolvePadding, topLayer } from '#lib/util/Floating.js';
	import { dismissable, manageFocus, syncTriggerAria } from '#lib/util/Popup.js';

	let {
		open = $bindable(false),
		x = 0,
		y = 0,
		anchor = null,
		positionAnchor = null,
		placement = 'bottom-start',
		viewportPadding,
		submenuPlacement = 'right',
		skipDisabled = false,
		items = [],
		minWidth = '11.25rem',
		searchable = false,
		filter,
		typeToSearch = false,
		searchPlaceholder = 'Search…',
		noResultsText = 'No matches',
		resultsText = (count: number) => (count === 1 ? '1 result' : `${count} results`),
		label,
		item: itemSnippet,
		onSelect,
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
		const q = query.trim();
		if (!searchable || !q) return items;
		const lower = q.toLowerCase();
		const matches = filter
			? (item: ContextMenuItem, parents: ContextMenuItem[]) => filter(item, q, parents)
			: (item: ContextMenuItem) =>
					(item.searchText ?? item.label ?? '').toLowerCase().includes(lower);
		return searchItems(items, matches);
	});

	/** Positioned against `positionAnchor` when given, else `anchor`. */
	let placeAt = $derived(positionAnchor ?? anchor);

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

	function handleSelect(item: ContextMenuItem, event: Event) {
		if (onSelect?.(item, event) === false) return;
		if (item.action?.(event) === false) return;
		close();
	}

	/** Top-level items, in order (not those of submenus, nor ones `skipDisabled` leaves out). */
	function topItems(): HTMLElement[] {
		if (!menuEl) return [];
		return Array.from(menuEl.querySelectorAll<HTMLElement>(`[data-pui-menu="${menuId}"]`)).filter(
			(el) => {
				const item = visibleItems[Number(el.dataset.index)];
				return !(skipDisabled && item?.disabled && !describeItem(item));
			}
		);
	}

	function firstItem(): HTMLElement | undefined {
		const rows = topItems();
		return (
			rows.find((b) => b.getAttribute('aria-disabled') !== 'true') ??
			rows[0] ??
			menuEl?.querySelector<HTMLElement>('[role="menu"]') ??
			undefined
		);
	}

	/** With `typeToSearch`, characters typed on an item go into the search field. */
	function typeIntoSearch(char: string): boolean {
		if (!searchEl) return false;
		query += char;
		searchEl.focus({ preventScroll: true });
		return true;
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
			if (enterIndex >= 0 && first) handleSelect(first, event);
		}
	}

	$effect(() => {
		if (!open) query = '';
	});

	// Clamp a coordinate-anchored menu into the viewport once it's measured. Hidden until
	// placed to avoid a flash. An element-anchored menu is placed by the floating attachment.
	$effect(() => {
		if (!open) {
			placed = false;
			return;
		}
		if (!menuEl) return;
		if (placeAt) {
			placed = true;
			return;
		}
		const anchorX = x;
		const anchorY = y;
		const pad = resolvePadding(viewportPadding);
		const rect = menuEl.getBoundingClientRect();
		const vw = document.documentElement.clientWidth;
		const vh = document.documentElement.clientHeight;
		let nx = Math.max(pad.left, anchorX);
		let ny = Math.max(pad.top, anchorY);
		if (nx + rect.width > vw - pad.right) nx = Math.max(pad.left, vw - rect.width - pad.right);
		if (ny + rect.height > vh - pad.bottom) ny = Math.max(pad.top, vh - rect.height - pad.bottom);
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
		if (!open || placeAt) return;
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
		{itemSnippet}
		{submenuPlacement}
		{skipDisabled}
		onType={searchable && typeToSearch ? typeIntoSearch : undefined}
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
	{#if placeAt}
		{const positionEl = $derived(placeAt)}
		{const focusEl = $derived(anchor)}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			bind:this={menuEl}
			class="pui-ctxmenu anchored {classes}"
			{@attach fromAction(
				floating,
				() =>
					({
						anchor: () => positionEl,
						placement,
						offset: 4,
						padding: viewportPadding
					}) as const
			)}
			{@attach fromAction(dismissable, () => ({ onDismiss: close, ignore: () => [focusEl] }))}
			onkeydown={onMenuKey}
			oncontextmenu={(e) => e.preventDefault()}
		>
			{@render menuContent()}
		</div>
	{:else}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			{@attach fromAction(topLayer)}
			{@attach fromAction(dismissable, () => ({ onDismiss: close }))}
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
