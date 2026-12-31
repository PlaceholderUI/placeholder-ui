<script lang="ts" module>
	import type { AutoScrollOptions } from '#lib/util/DragDrop.js';
	import type { SortableTag } from './Sortable.svelte';

	export interface MultiSortableProps<T> {
		/** Items in this list — bindable so reorders and transfers write back */
		items: T[];
		/** Renders each item. Receives (item, index, dragging). */
		children: import('svelte').Snippet<[T, number, boolean]>;
		/** Stable key per item — defaults to index (not safe for reordered lists with snippets that need identity) */
		getKey?: (item: T, index: number) => string | number;
		/** Layout direction */
		direction?: 'vertical' | 'horizontal';
		/** When true, items can't be dragged out of this list (drops in are still allowed) */
		disabled?: boolean;
		/** CSS selector for drag handle within each item. When set, drag starts only from this element. */
		handle?: string;
		/** Group name — lists sharing a group can move items between each other */
		group?: string;
		/** FLIP animation duration in ms when items shift (reorder, receive, or transfer out).
		 * 0 disables. Requires a stable getKey — with the default index key nothing moves. */
		animation?: number;
		/** Gate incoming items from other lists. Return false to reject. Local reorders are always allowed. */
		canReceive?: (item: T) => boolean;
		/** Rendered when the list is empty — useful as a visible drop target for the first item. */
		placeholder?: import('svelte').Snippet;
		/** Fires when this list changes (reorder, item received, or item removed by transfer out) */
		onChange?: (items: T[]) => void;
		/** Additional CSS classes on the container */
		class?: string;
		/** Container element. `ul`/`ol` render items as `li`; `tbody` renders them as `tr`, so the
		 * list can sit inside a `<table>` (the `children` snippet then renders the row's cells, and
		 * `placeholder` is wrapped in a full-width row). */
		as?: SortableTag;
		/** Scroll the nearest scrollable container (or the page) while dragging near its edge.
		 * Default true; pass `{ edge, maxSpeed }` (px) to tune it. */
		autoScroll?: boolean | AutoScrollOptions;
		/** Columns the placeholder row spans when `as="tbody"` (default 1) */
		placeholderColspan?: number;
		/** Accessible name of the list (aria-label), also used to name it in keyboard
		 * announcements when an item moves between lists */
		label?: string;
		/** Name of an item in keyboard announcements and in the accessible name of an icon-only
		 * `handle` ("Move …"). Defaults to the item's rendered text. */
		itemLabel?: (item: T, index: number) => string;
		/** Keyboard instructions given to screen readers as the description of each item (or its
		 * `handle`). Defaults to English instructions for the list's direction. */
		instructions?: string;
		/** Built-in keyboard moves (Space/Enter to pick up, arrow keys to move within and between
		 * lists, Escape to cancel), with its focusability, instructions and handle button
		 * semantics. Default true; pass false when the item or `handle` already handles the
		 * keyboard itself. */
		keyboard?: boolean;
	}

	/** A keyboard pick-up, handed from list to list as the item moves between them. */
	interface KeyboardSession {
		item: unknown;
		label: string;
		originId: string;
		originIndex: number;
	}

	/** A mounted list, as seen by the other lists of its group during keyboard moves. */
	interface KeyboardList {
		id: string;
		type: () => string;
		element: () => HTMLElement | undefined;
		name: () => string | undefined;
		/** Whether a keyboard move may bring `item` into this list */
		receives: (item: unknown) => boolean;
		count: () => number;
		/** Insert a moved item and focus it, still picked up (`move`) or put down (`cancel`). */
		receive: (index: number, session: KeyboardSession, mode: 'move' | 'cancel') => void;
	}

	const keyboardLists = new Set<KeyboardList>();

	/** The mounted lists sharing `type`, in document order. */
	function groupLists(type: string): KeyboardList[] {
		return [...keyboardLists]
			.filter((list) => list.type() === type && list.element())
			.sort((a, b) =>
				a.element()!.compareDocumentPosition(b.element()!) & Node.DOCUMENT_POSITION_FOLLOWING
					? -1
					: 1
			);
	}
</script>

<script lang="ts" generics="T">
	import { fromAction } from 'svelte/attachments';
	import { tick, untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { draggable, droppable, type DragContext } from '#lib/util/DragDrop.js';
	import { announce } from '#lib/util/Announce.js';
	import {
		isSortableGrabKey,
		sortableArrowStep,
		sortableFindItem,
		sortableIndexKey,
		sortableInstructions,
		sortableItemTag,
		sortableItemText,
		sortableKeyboard,
		sortableKeyboardTarget
	} from './Sortable.svelte';

	let {
		items = $bindable(),
		children,
		getKey = sortableIndexKey,
		direction = 'vertical',
		disabled = false,
		handle,
		group = 'default',
		animation = 150,
		canReceive,
		placeholder,
		onChange,
		class: classes = '',
		as = 'div',
		autoScroll = true,
		placeholderColspan = 1,
		label,
		itemLabel,
		instructions,
		keyboard = true
	}: MultiSortableProps<T> = $props();

	const itemTag = $derived(sortableItemTag(as));

	const uid = $props.id();
	const instructionsId = `${uid}-instructions`;
	const instructionsText = $derived(
		instructions ??
			(direction === 'vertical'
				? 'To move, press Space or Enter to pick up the item. Use the Up and Down arrow keys to move it within the list, and the Left and Right arrow keys to move it to another list. Press Space or Enter to drop it, or Escape to cancel.'
				: 'To move, press Space or Enter to pick up the item. Use the Left and Right arrow keys to move it within the list, and the Up and Down arrow keys to move it to another list. Press Space or Enter to drop it, or Escape to cancel.')
	);

	const SORTABLE_ID = Math.random().toString(36).slice(2);
	const TYPE = $derived(`pui-multisortable:${group}`);

	const reducedMotion =
		typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const flipDuration = $derived(reducedMotion ? 0 : animation);

	interface MultiSortablePayload {
		sortableId: string;
		index: number;
		item: T;
		/** Removes the item from its source list — called by the target after inserting. */
		onRemove: () => void;
	}

	let draggingIndex = $state<number | null>(null);
	let dropIndex = $state<number | null>(null);
	let dropPosition = $state<'before' | 'after'>('before');
	let container = $state<HTMLElement>();

	function removeAt(index: number) {
		const next = items.slice();
		next.splice(index, 1);
		items = next;
		// This runs when the item is transferred to another list, which detaches the dragged
		// element from the DOM. A detached element never fires `dragend`, so onDragEnd won't
		// reset our state — clear it here or the item shifting into this slot stays faded.
		draggingIndex = null;
		dropIndex = null;
		onChange?.(next);
	}

	/** Reorder within this list (drag originated here). */
	function applyMove(from: number, target: number, position: 'before' | 'after') {
		let to = target + (position === 'after' ? 1 : 0);
		if (to > from) to--;
		if (from === to) return;
		const next = items.slice();
		const [moved] = next.splice(from, 1);
		next.splice(to, 0, moved);
		items = next;
		onChange?.(next);
	}

	/** Insert an item received from another list at the current drop marker. */
	function applyInsert(item: T, target: number | null, position: 'before' | 'after') {
		const to = target === null ? items.length : target + (position === 'after' ? 1 : 0);
		const next = items.slice();
		next.splice(to, 0, item);
		items = next;
		onChange?.(next);
	}

	function accepts(ctx: DragContext<MultiSortablePayload>): boolean {
		// Reorders from this same list are always allowed.
		if (ctx.payload.sortableId === SORTABLE_ID) return true;
		return !canReceive || canReceive(ctx.payload.item);
	}

	/**
	 * Positioning lives on the container (not per item) so empty lists, gaps, and
	 * the space after the last item are all valid drop targets. Walks the rendered
	 * item rects and picks the insertion marker from the pointer position.
	 */
	function handleDragOver(e: DragEvent, ctx: DragContext<MultiSortablePayload>) {
		if (!accepts(ctx)) return;
		const host = container;
		if (!host) return;
		const itemEls = Array.from(host.querySelectorAll<HTMLElement>(':scope > .pui-msortable-item'));
		if (itemEls.length === 0) {
			dropIndex = null;
			return;
		}
		for (let idx = 0; idx < itemEls.length; idx++) {
			const rect = itemEls[idx].getBoundingClientRect();
			const mid =
				direction === 'vertical' ? rect.top + rect.height / 2 : rect.left + rect.width / 2;
			const pointer = direction === 'vertical' ? e.clientY : e.clientX;
			if (pointer < mid) {
				dropIndex = idx;
				dropPosition = 'before';
				return;
			}
		}
		dropIndex = itemEls.length - 1;
		dropPosition = 'after';
	}

	function handleDrop(ctx: DragContext<MultiSortablePayload>) {
		if (!accepts(ctx)) return;
		if (ctx.payload.sortableId === SORTABLE_ID) {
			// Local reorder — the dragged item is guaranteed to be in this list.
			if (dropIndex !== null) applyMove(ctx.payload.index, dropIndex, dropPosition);
		} else {
			// Cross-list transfer: insert here, then have the source drop it.
			applyInsert(ctx.payload.item, dropIndex, dropPosition);
			ctx.payload.onRemove();
		}
		dropIndex = null;
	}

	// --- Keyboard moves ---
	// Space/Enter picks the focused item up. Arrow keys along the list (and Home/End) move it
	// within the list; arrow keys across it move it to the previous/next list of the group (in
	// document order) that accepts it. Space/Enter drops it and Escape returns it to where it
	// was picked up. Each move is applied (and onChange fired) as it happens, like a drop.

	/** Index of the item picked up with the keyboard, while it is in this list */
	let grabbedIndex = $state<number | null>(null);
	let session: KeyboardSession | null = null;
	/** The picked-up item's key in this list, to follow it when `items` changes */
	let grabbedKey: string | number = '';
	/** Set while a move re-renders the list, so the focus it drops doesn't count as leaving. */
	let keyboardBusy = false;

	function itemElements(): HTMLElement[] {
		return container
			? Array.from(container.querySelectorAll<HTMLElement>(':scope > .pui-msortable-item'))
			: [];
	}

	function labelAt(index: number, el?: HTMLElement): string {
		if (itemLabel) return itemLabel(items[index], index);
		const node = el ?? itemElements()[index];
		return (node && sortableItemText(node)) || `Item ${index + 1}`;
	}

	/** This list's name in announcements: its label, else its place in the group. */
	function listName(): string | undefined {
		if (label) return label;
		const lists = groupLists(TYPE);
		if (lists.length < 2) return undefined;
		return `list ${lists.indexOf(self) + 1} of ${lists.length}`;
	}

	function where(index: number, withList: boolean): string {
		const name = withList ? listName() : undefined;
		return `position ${index + 1} of ${items.length}${name ? ` in ${name}` : ''}`;
	}

	async function focusItem(index: number) {
		await tick();
		const el = itemElements()[index];
		if (el) sortableKeyboardTarget(el, handle)?.focus();
		keyboardBusy = false;
	}

	/** Replace the items as one keyboard step, keeping focus handling quiet meanwhile. */
	function commit(next: T[]) {
		keyboardBusy = true;
		items = next;
		onChange?.(next);
	}

	const self: KeyboardList = {
		id: SORTABLE_ID,
		type: () => TYPE,
		element: () => container,
		name: () => listName(),
		// A disabled list's items can't be focused or picked up, so keyboard moves skip it.
		receives: (item) => keyboard && !disabled && (!canReceive || canReceive(item as T)),
		count: () => items.length,
		receive: (index, moved, mode) => {
			const at = Math.max(0, Math.min(items.length, index));
			const next = items.slice();
			next.splice(at, 0, moved.item as T);
			commit(next);
			if (mode === 'move') {
				session = moved;
				grabbedIndex = at;
				grabbedKey = getKey(moved.item as T, at);
				announce(`${moved.label} moved to ${where(at, true)}.`);
			} else {
				announce(`Move cancelled. ${moved.label} is back at ${where(at, true)}.`);
			}
			focusItem(at);
		}
	};

	$effect(() => {
		keyboardLists.add(self);
		return () => {
			keyboardLists.delete(self);
		};
	});

	function keyboardGrab(index: number) {
		session = {
			item: items[index],
			label: labelAt(index),
			originId: SORTABLE_ID,
			originIndex: index
		};
		grabbedIndex = index;
		grabbedKey = getKey(items[index], index);
		const at = where(index, true);
		announce(`Picked up ${session.label}. ${at[0].toUpperCase()}${at.slice(1)}.`);
	}

	function keyboardMoveWithin(to: number) {
		const from = grabbedIndex;
		if (from === null || !session) return;
		const target = Math.max(0, Math.min(items.length - 1, to));
		if (target === from) {
			announce(`${session.label} is at ${where(from, false)}.`);
			return;
		}
		const next = items.slice();
		const [moved] = next.splice(from, 1);
		next.splice(target, 0, moved);
		commit(next);
		grabbedIndex = target;
		focusItem(target);
		announce(`${session.label} moved to ${where(target, false)}.`);
	}

	function keyboardMoveAcross(step: -1 | 1) {
		const from = grabbedIndex;
		const moving = session;
		if (from === null || !moving) return;
		const lists = groupLists(TYPE);
		let rejectedBy: KeyboardList | undefined;
		for (let k = lists.indexOf(self) + step; k >= 0 && k < lists.length; k += step) {
			const list = lists[k];
			if (!list.receives(moving.item)) {
				rejectedBy ??= list;
				continue;
			}
			const next = items.slice();
			next.splice(from, 1);
			grabbedIndex = null;
			session = null;
			commit(next);
			list.receive(Math.min(from, list.count()), moving, 'move');
			tick().then(() => (keyboardBusy = false));
			return;
		}
		announce(
			rejectedBy
				? `${moving.label} can't be moved to ${rejectedBy.name() ?? 'that list'}.`
				: `${moving.label} is in the ${step < 0 ? 'first' : 'last'} list.`
		);
	}

	function keyboardDrop() {
		const at = grabbedIndex;
		if (at === null || !session) return;
		const dropped = session.label;
		grabbedIndex = null;
		session = null;
		announce(`${dropped} dropped at ${where(at, true)}.`);
	}

	function keyboardCancel() {
		const at = grabbedIndex;
		const moving = session;
		if (at === null || !moving) return;
		grabbedIndex = null;
		session = null;
		if (moving.originId === SORTABLE_ID) {
			const to = Math.max(0, Math.min(items.length - 1, moving.originIndex));
			if (to !== at) {
				const next = items.slice();
				const [moved] = next.splice(at, 1);
				next.splice(to, 0, moved);
				commit(next);
				focusItem(to);
			}
			announce(`Move cancelled. ${moving.label} is back at ${where(to, false)}.`);
			return;
		}
		const origin = [...keyboardLists].find((list) => list.id === moving.originId);
		if (!origin) {
			announce(`${moving.label} dropped at ${where(at, true)}.`);
			return;
		}
		const next = items.slice();
		next.splice(at, 1);
		commit(next);
		origin.receive(moving.originIndex, moving, 'cancel');
		tick().then(() => (keyboardBusy = false));
	}

	function onItemKeydown(e: KeyboardEvent, index: number) {
		if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
		if (grabbedIndex === null) {
			if (isSortableGrabKey(e) && !e.repeat) {
				e.preventDefault();
				keyboardGrab(index);
			}
			return;
		}
		if (isSortableGrabKey(e)) {
			e.preventDefault();
			if (!e.repeat) keyboardDrop();
		} else if (e.key === 'Escape') {
			// Also keeps an enclosing dialog open
			e.preventDefault();
			e.stopPropagation();
			keyboardCancel();
		} else if (e.key === 'Home' || e.key === 'End') {
			e.preventDefault();
			keyboardMoveWithin(e.key === 'Home' ? 0 : items.length - 1);
		} else {
			const rtl = !!container && getComputedStyle(container).direction === 'rtl';
			const along = sortableArrowStep(e.key, direction, rtl);
			const across = sortableArrowStep(
				e.key,
				direction === 'vertical' ? 'horizontal' : 'vertical',
				rtl
			);
			if (along) {
				e.preventDefault();
				keyboardMoveWithin(grabbedIndex + along);
			} else if (across) {
				e.preventDefault();
				keyboardMoveAcross(across);
			}
		}
	}

	function onItemFocusout() {
		// Tabbing or clicking away drops the item where it is. focusout also fires while the list
		// re-renders (a keyed move detaches the focused element), where changing state would throw,
		// and the code that moved the item may put focus back. So check once things have settled
		// (untracked: this can run inside the each block's update).
		if (untrack(() => grabbedIndex) === null || keyboardBusy) return;
		setTimeout(() => {
			if (grabbedIndex === null || keyboardBusy) return;
			const el = itemElements()[grabbedIndex];
			const target = el && sortableKeyboardTarget(el, handle);
			if (!target || document.activeElement !== target) keyboardDrop();
		});
	}

	// Follow the picked-up item when `items` changes from outside (a parent re-sort, a data
	// refresh, a consumer's own move); end the pick-up if it was removed, or drop it if keyboard
	// moves are turned off.
	$effect.pre(() => {
		const list = items.slice();
		const active = keyboard && !disabled;
		untrack(() => {
			if (grabbedIndex === null || !session) return;
			const at = sortableFindItem(list, session.item as T, grabbedIndex, getKey, grabbedKey);
			if (at >= 0) {
				grabbedIndex = at;
				if (!active) keyboardDrop();
				return;
			}
			grabbedIndex = null;
			session = null;
		});
	});
</script>

<svelte:element
	this={as}
	bind:this={container}
	class={[
		`pui-msortable ${direction} ${classes}`,
		{
			'is-empty': items.length === 0,
			'is-list': as === 'ul' || as === 'ol',
			'is-table': as === 'tbody'
		}
	]}
	role={as === 'div' ? 'list' : undefined}
	aria-label={label}
	{@attach fromAction(sortableInstructions, () => ({ id: instructionsId, text: instructionsText }))}
	{@attach fromAction(droppable, () => ({
		accepts: TYPE,
		canDrop: (ctx) => accepts(ctx as DragContext<MultiSortablePayload>),
		onDragOver: (ctx, e) => handleDragOver(e, ctx as DragContext<MultiSortablePayload>),
		onDragLeave: () => {
			dropIndex = null;
		},
		onDrop: (ctx) => handleDrop(ctx as DragContext<MultiSortablePayload>)
	}))}
>
	{#each items as item, i (getKey(item, i))}
		<svelte:element
			this={itemTag}
			class={[
				'pui-msortable-item',
				{
					'is-dragging': draggingIndex === i,
					'drop-before': dropIndex === i && dropPosition === 'before' && draggingIndex !== i,
					'drop-after': dropIndex === i && dropPosition === 'after' && draggingIndex !== i,
					'is-grabbed': grabbedIndex === i
				}
			]}
			role={itemTag === 'div' ? 'listitem' : undefined}
			animate:flip={{ duration: flipDuration }}
			{@attach fromAction(sortableKeyboard, () => ({
				handle,
				enabled: keyboard && !disabled,
				describedby: instructionsId,
				grabbed: grabbedIndex === i,
				label: () => labelAt(i),
				onkeydown: (e) => onItemKeydown(e, i),
				onfocusout: onItemFocusout
			}))}
			{@attach fromAction(draggable, () => ({
				payload: {
					sortableId: SORTABLE_ID,
					index: i,
					item,
					onRemove: () => removeAt(i)
				} satisfies MultiSortablePayload,
				type: TYPE,
				source: SORTABLE_ID,
				disabled,
				handle,
				autoScroll,
				onDragStart: () => {
					if (grabbedIndex !== null) keyboardDrop();
					draggingIndex = i;
				},
				onDragEnd: () => {
					draggingIndex = null;
					dropIndex = null;
				}
			}))}
		>
			{@render children(item, i, draggingIndex === i || grabbedIndex === i)}
		</svelte:element>
	{/each}

	{#if items.length === 0 && placeholder}
		{#if as === 'tbody'}
			<tr class="pui-msortable-placeholder-row">
				<td colspan={placeholderColspan}>
					<div class="pui-msortable-placeholder">{@render placeholder()}</div>
				</td>
			</tr>
		{:else if as === 'ul' || as === 'ol'}
			<li class="pui-msortable-placeholder">{@render placeholder()}</li>
		{:else}
			<div class="pui-msortable-placeholder" role="listitem">{@render placeholder()}</div>
		{/if}
	{/if}
</svelte:element>

<style>
	.pui-msortable {
		display: flex;
		gap: 0.25rem;
	}

	.pui-msortable.vertical {
		flex-direction: column;
	}

	.pui-msortable.horizontal {
		flex-direction: row;
	}

	/* Keep empty lists a valid, visible drop target. */
	.pui-msortable.is-empty {
		min-height: 2.5rem;
	}

	.pui-msortable-item {
		position: relative;
		transition: opacity 0.15s ease;
	}

	.pui-msortable-item.is-dragging {
		opacity: 0.35;
	}

	.pui-msortable-item:focus-visible,
	.pui-msortable-item :global([data-pui-sortable-handle]:focus-visible) {
		outline: 0.125rem solid var(--ui-focus-color);
		outline-offset: 2px;
	}

	/* Picked up with the keyboard */
	.pui-msortable-item.is-grabbed {
		outline: 0.125rem dashed var(--ui-focus-color);
		outline-offset: 2px;
	}

	.pui-msortable-item::before,
	.pui-msortable-item::after {
		content: '';
		position: absolute;
		background: var(--ui-tertiary);
		border-radius: 2px;
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.1s ease;
	}

	.pui-msortable.vertical > .pui-msortable-item::before,
	.pui-msortable.vertical > .pui-msortable-item::after {
		left: 0;
		right: 0;
		height: 2px;
	}

	.pui-msortable.vertical > .pui-msortable-item::before {
		top: -2px;
	}

	.pui-msortable.vertical > .pui-msortable-item::after {
		bottom: -2px;
	}

	.pui-msortable.horizontal > .pui-msortable-item::before,
	.pui-msortable.horizontal > .pui-msortable-item::after {
		top: 0;
		bottom: 0;
		width: 2px;
	}

	.pui-msortable.horizontal > .pui-msortable-item::before {
		left: -2px;
	}

	.pui-msortable.horizontal > .pui-msortable-item::after {
		right: -2px;
	}

	.pui-msortable-item.drop-before::before {
		opacity: 1;
	}

	.pui-msortable-item.drop-after::after {
		opacity: 1;
	}

	.pui-msortable.is-list {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* Inside a table the rows keep table layout; flex would break the columns. */
	.pui-msortable.is-table {
		display: table-row-group;
	}

	.pui-msortable.is-table > .pui-msortable-item {
		position: static;
	}

	/* Table rows can't position a pseudo-element line, so the marker is drawn on the cells. */
	.pui-msortable.is-table > .pui-msortable-item::before,
	.pui-msortable.is-table > .pui-msortable-item::after {
		display: none;
	}

	.pui-msortable.is-table > .pui-msortable-item.drop-before > :global(td),
	.pui-msortable.is-table > .pui-msortable-item.drop-before > :global(th) {
		box-shadow: inset 0 2px 0 var(--ui-tertiary);
	}

	.pui-msortable.is-table > .pui-msortable-item.drop-after > :global(td),
	.pui-msortable.is-table > .pui-msortable-item.drop-after > :global(th) {
		box-shadow: inset 0 -2px 0 var(--ui-tertiary);
	}

	.pui-msortable-placeholder-row > td {
		height: 2.5rem;
	}

	.pui-msortable-placeholder {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		pointer-events: none;
	}
</style>
