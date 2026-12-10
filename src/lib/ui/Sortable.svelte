<script lang="ts" module>
	import type { AutoScrollOptions } from '#lib/util/DragDrop.js';

	export interface SortableProps<T> {
		/** Items to render — bindable so reorders write back */
		items: T[];
		/** Renders each item. Receives (item, index, dragging). */
		children: import('svelte').Snippet<[T, number, boolean]>;
		/** Stable key per item — defaults to index (not safe for reordered lists with snippets that need identity) */
		getKey?: (item: T, index: number) => string | number;
		/** Layout direction */
		direction?: 'vertical' | 'horizontal';
		/** When true, dragging is disabled */
		disabled?: boolean;
		/** CSS selector for drag handle within each item. When set, drag starts only from this element. */
		handle?: string;
		/** Group name — scopes this list's drag type. Note: Sortable is single-list reorder only; to move
		 * items between containers use MultiSortable, whose grouped lists exchange items. */
		group?: string;
		/** FLIP animation duration in ms as items shift during a drag. 0 disables. Requires a stable
		 * getKey — with the default index key, reordering swaps content in place and nothing moves. */
		animation?: number;
		/** Fires when the order changes */
		onChange?: (items: T[]) => void;
		/** Additional CSS classes on the container */
		class?: string;
		/** Container element. `ul`/`ol` render items as `li`; `tbody` renders them as `tr`, so the
		 * list can sit inside a `<table>` (the `children` snippet then renders the row's cells). */
		as?: SortableTag;
		/** `live` (default) moves the item through the list as the pointer passes other items;
		 * `drop` leaves the order alone while dragging, shows a marker line where the item will
		 * land, and moves it only when it's dropped */
		reorder?: 'live' | 'drop';
		/** Scroll the nearest scrollable container (or the page) while dragging near its edge.
		 * Default true; pass `{ edge, maxSpeed }` (px) to tune it. */
		autoScroll?: boolean | AutoScrollOptions;
	}

	/** Container elements a sortable list can render as */
	export type SortableTag = 'div' | 'ul' | 'ol' | 'tbody';

	/** The item element that goes with a container element */
	export function sortableItemTag(tag: SortableTag): 'div' | 'li' | 'tr' {
		if (tag === 'tbody') return 'tr';
		if (tag === 'ul' || tag === 'ol') return 'li';
		return 'div';
	}
</script>

<script lang="ts" generics="T">
	import { flip } from 'svelte/animate';
	import { draggable, droppable, type DragContext } from '#lib/util/DragDrop.js';

	let {
		items = $bindable(),
		children,
		getKey = (_: T, i: number) => i,
		direction = 'vertical',
		disabled = false,
		handle,
		group = 'default',
		animation = 150,
		onChange,
		class: classes = '',
		as = 'div',
		reorder = 'live',
		autoScroll = true
	}: SortableProps<T> = $props();

	const itemTag = $derived(sortableItemTag(as));

	const SORTABLE_ID = Math.random().toString(36).slice(2);
	const TYPE = $derived(`pui-sortable:${group}`);

	const reducedMotion =
		typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const flipDuration = $derived(reducedMotion ? 0 : animation);

	interface SortablePayload {
		sortableId: string;
		index: number;
	}

	let draggingIndex = $state<number | null>(null);
	let container = $state<HTMLElement>();
	/** Order at drag start — restored if the drag is cancelled (Esc or dropped outside the list). */
	let dragSnapshot: T[] | null = null;
	let dropped = false;
	/** With `reorder="drop"`: the slot (0..items.length) the dragged item would be inserted at. */
	let dropSlot = $state<number | null>(null);
	/** A slot next to the dragged item leaves the order unchanged, so it shows no marker. */
	const markerSlot = $derived(
		dropSlot === null ||
			draggingIndex === null ||
			dropSlot === draggingIndex ||
			dropSlot === draggingIndex + 1
			? null
			: dropSlot
	);

	function isOwnDrag(ctx: DragContext<SortablePayload>) {
		return ctx.payload.sortableId === SORTABLE_ID;
	}

	/**
	 * Live reorder: instead of showing a drop marker, the dragged item moves in the array
	 * as the pointer crosses item midpoints and FLIP animates everything into place. The
	 * target slot is the number of midpoints (dragged item excluded) the pointer has
	 * passed — comparing that against the current index is what keeps this stable while
	 * displaced items are still animating under the pointer.
	 */
	function handleDragOver(e: DragEvent, ctx: DragContext<SortablePayload>) {
		if (!isOwnDrag(ctx) || draggingIndex === null || !container) return;
		const els = container.querySelectorAll<HTMLElement>(':scope > .pui-sortable-item');
		const pointer = direction === 'vertical' ? e.clientY : e.clientX;
		if (reorder === 'drop') {
			// The slot is the number of item midpoints (dragged item included) above the pointer.
			let slot = 0;
			for (const el of els) {
				const rect = el.getBoundingClientRect();
				const mid =
					direction === 'vertical' ? rect.top + rect.height / 2 : rect.left + rect.width / 2;
				if (pointer > mid) slot++;
			}
			dropSlot = slot;
			return;
		}
		let target = 0;
		for (let idx = 0; idx < els.length; idx++) {
			if (idx === draggingIndex) continue;
			const rect = els[idx].getBoundingClientRect();
			const mid =
				direction === 'vertical' ? rect.top + rect.height / 2 : rect.left + rect.width / 2;
			if (pointer > mid) target++;
		}
		if (target === draggingIndex) return;
		const next = items.slice();
		const [moved] = next.splice(draggingIndex, 1);
		next.splice(target, 0, moved);
		items = next;
		draggingIndex = target;
	}

	function handleDrop(ctx: DragContext<SortablePayload>) {
		if (!isOwnDrag(ctx)) return;
		dropped = true;
		if (reorder === 'drop') {
			const from = draggingIndex;
			const slot = markerSlot;
			dropSlot = null;
			if (from === null || slot === null) return;
			const next = items.slice();
			const [moved] = next.splice(from, 1);
			next.splice(slot > from ? slot - 1 : slot, 0, moved);
			items = next;
			onChange?.(next);
			return;
		}
		const snapshot = dragSnapshot;
		if (snapshot && items.some((item, idx) => item !== snapshot[idx])) {
			onChange?.(items);
		}
	}
</script>

<svelte:element
	this={as}
	bind:this={container}
	class="pui-sortable {direction} {classes}"
	class:is-list={as === 'ul' || as === 'ol'}
	class:is-table={as === 'tbody'}
	use:droppable={{
		accepts: TYPE,
		canDrop: (ctx) => isOwnDrag(ctx as DragContext<SortablePayload>),
		onDragOver: (ctx, e) => handleDragOver(e, ctx as DragContext<SortablePayload>),
		onDragLeave: () => {
			dropSlot = null;
		},
		onDrop: (ctx) => handleDrop(ctx as DragContext<SortablePayload>)
	}}
>
	{#each items as item, i (getKey(item, i))}
		<svelte:element
			this={itemTag}
			class="pui-sortable-item"
			class:is-dragging={draggingIndex === i}
			class:drop-before={markerSlot === i}
			class:drop-after={markerSlot === items.length && i === items.length - 1}
			animate:flip={{ duration: flipDuration }}
			use:draggable={{
				payload: { sortableId: SORTABLE_ID, index: i } satisfies SortablePayload,
				type: TYPE,
				source: SORTABLE_ID,
				disabled,
				handle,
				autoScroll,
				onDragStart: () => {
					draggingIndex = i;
					dragSnapshot = reorder === 'live' ? items.slice() : null;
					dropped = false;
				},
				onDragEnd: () => {
					if (!dropped && dragSnapshot) items = dragSnapshot;
					draggingIndex = null;
					dragSnapshot = null;
					dropSlot = null;
				}
			}}
		>
			{@render children(item, i, draggingIndex === i)}
		</svelte:element>
	{/each}
</svelte:element>

<style>
	.pui-sortable {
		display: flex;
		gap: 0.25rem;
	}

	.pui-sortable.vertical {
		flex-direction: column;
	}

	.pui-sortable.horizontal {
		flex-direction: row;
	}

	.pui-sortable-item {
		position: relative;
		transition: opacity 0.15s ease;
	}

	.pui-sortable-item.is-dragging {
		opacity: 0.35;
	}

	.pui-sortable.is-list {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* Inside a table the rows keep table layout; flex would break the columns. */
	.pui-sortable.is-table {
		display: table-row-group;
	}

	.pui-sortable.is-table > .pui-sortable-item {
		position: static;
	}

	/* Drop marker (reorder="drop"): a line on the edge the item will land against. */
	.pui-sortable-item::before,
	.pui-sortable-item::after {
		content: '';
		position: absolute;
		background: var(--ui-tertiary);
		border-radius: 2px;
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.1s ease;
	}

	.pui-sortable.vertical > .pui-sortable-item::before,
	.pui-sortable.vertical > .pui-sortable-item::after {
		left: 0;
		right: 0;
		height: 2px;
	}

	.pui-sortable.vertical > .pui-sortable-item::before {
		top: -2px;
	}

	.pui-sortable.vertical > .pui-sortable-item::after {
		bottom: -2px;
	}

	.pui-sortable.horizontal > .pui-sortable-item::before,
	.pui-sortable.horizontal > .pui-sortable-item::after {
		top: 0;
		bottom: 0;
		width: 2px;
	}

	.pui-sortable.horizontal > .pui-sortable-item::before {
		left: -2px;
	}

	.pui-sortable.horizontal > .pui-sortable-item::after {
		right: -2px;
	}

	.pui-sortable-item.drop-before::before,
	.pui-sortable-item.drop-after::after {
		opacity: 1;
	}

	/* Table rows can't position a pseudo-element line, so the marker is drawn on the cells. */
	.pui-sortable.is-table > .pui-sortable-item::before,
	.pui-sortable.is-table > .pui-sortable-item::after {
		display: none;
	}

	.pui-sortable.is-table > .pui-sortable-item.drop-before > :global(td),
	.pui-sortable.is-table > .pui-sortable-item.drop-before > :global(th) {
		box-shadow: inset 0 2px 0 var(--ui-tertiary);
	}

	.pui-sortable.is-table > .pui-sortable-item.drop-after > :global(td),
	.pui-sortable.is-table > .pui-sortable-item.drop-after > :global(th) {
		box-shadow: inset 0 -2px 0 var(--ui-tertiary);
	}
</style>
