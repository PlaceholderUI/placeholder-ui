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
		/** Name of an item in keyboard announcements and in the accessible name of an icon-only
		 * `handle` ("Move …"). Defaults to the item's rendered text. */
		itemLabel?: (item: T, index: number) => string;
		/** Keyboard instructions given to screen readers as the description of each item (or its
		 * `handle`). Defaults to English instructions for the list's direction. */
		instructions?: string;
		/** Built-in keyboard reordering (Space/Enter to pick up, arrow keys to move, Escape to
		 * cancel), with its focusability, instructions and handle button semantics. Default true;
		 * pass false when the item or `handle` already handles the keyboard itself. */
		keyboard?: boolean;
	}

	/** Container elements a sortable list can render as */
	export type SortableTag = 'div' | 'ul' | 'ol' | 'tbody';

	/** The item element that goes with a container element */
	export function sortableItemTag(tag: SortableTag): 'div' | 'li' | 'tr' {
		if (tag === 'tbody') return 'tr';
		if (tag === 'ul' || tag === 'ol') return 'li';
		return 'div';
	}

	// --- Keyboard reordering, shared with MultiSortable ---

	/** The element that takes keyboard focus for an item: its handle when one is set. */
	export function sortableKeyboardTarget(item: Element, handle?: string): HTMLElement | null {
		return handle ? item.querySelector<HTMLElement>(handle) : (item as HTMLElement);
	}

	const TEXT_FIELD =
		'input:not([type]), input[type="text"], input[type="search"], textarea, select';
	const SKIP_TEXT =
		'button, [role="button"], [aria-hidden="true"], [hidden], script, style, template';

	/**
	 * An item's name from its content (used when no `itemLabel` is given): its text and the values
	 * of its text fields, in order, whitespace collapsed. Buttons and hidden content are left out,
	 * so a row's "Remove" button doesn't name it. Falls back to the whole rendered text.
	 */
	export function sortableItemText(item: HTMLElement): string {
		const parts: string[] = [];
		const walk = (node: Node) => {
			for (const child of node.childNodes) {
				if (child.nodeType === Node.TEXT_NODE) {
					parts.push(child.textContent ?? '');
				} else if (child instanceof HTMLElement) {
					if (child.matches(SKIP_TEXT)) continue;
					if (child.matches(TEXT_FIELD)) {
						const field = child as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
						parts.push(` ${field.value} `);
					} else {
						walk(child);
						parts.push(' ');
					}
				}
			}
		};
		walk(item);
		const text = parts.join('').replace(/\s+/g, ' ').trim();
		return text || (item.innerText || item.textContent || '').replace(/\s+/g, ' ').trim();
	}

	/** The default `getKey`: an item's index, which can't identify it once the list reorders. */
	export function sortableIndexKey(_item: unknown, index: number): number {
		return index;
	}

	/**
	 * Where the item picked up with the keyboard is now, after `items` changed (by a keyboard move
	 * or from outside, such as a parent re-sort): its last index if it's still there, else wherever
	 * it moved to, matched by identity or (with a real `getKey`) by key. -1 when it's gone.
	 */
	export function sortableFindItem<T>(
		items: T[],
		item: T,
		lastIndex: number,
		getKey: (item: T, index: number) => string | number,
		key: string | number
	): number {
		if (items[lastIndex] === item) return lastIndex;
		const found = items.indexOf(item);
		if (found >= 0 || getKey === sortableIndexKey) return found;
		return items.findIndex((candidate, i) => getKey(candidate, i) === key);
	}

	/** -1 / 1 for an arrow key that moves along `axis` (mirrored in right-to-left layouts), else 0. */
	export function sortableArrowStep(
		key: string,
		axis: 'vertical' | 'horizontal',
		rtl: boolean
	): -1 | 0 | 1 {
		if (axis === 'vertical') return key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
		if (key === 'ArrowLeft') return rtl ? 1 : -1;
		if (key === 'ArrowRight') return rtl ? -1 : 1;
		return 0;
	}

	/**
	 * Renders the hidden instructions element that items reference with aria-describedby. It
	 * lives outside the list (a `tbody` can't hold it), in the list's dialog when it has one.
	 */
	export function sortableInstructions(node: HTMLElement, params: { id: string; text: string }) {
		const el = document.createElement('div');
		el.hidden = true;
		const apply = (p: { id: string; text: string }) => {
			el.id = p.id;
			el.textContent = p.text;
		};
		apply(params);
		(node.closest('dialog') ?? document.body).append(el);
		return {
			update: apply,
			destroy() {
				el.remove();
			}
		};
	}

	export interface SortableKeyboardOptions {
		/** Selector of the handle inside the item; the item itself takes focus when unset */
		handle?: string;
		/** When false, the item gets no keyboard attributes or handling */
		enabled: boolean;
		/** Id of the instructions element */
		describedby: string;
		/** Whether the item is currently picked up */
		grabbed: boolean;
		/** Item name, for the accessible name of a handle that has none */
		label: () => string;
		onkeydown: (event: KeyboardEvent) => void;
		onfocusout: (event: FocusEvent) => void;
	}

	const NATIVELY_FOCUSABLE = 'a[href], button, input, select, textarea, summary, [contenteditable]';
	const NATIVE_BUTTON = 'button, input[type="button"], input[type="submit"], input[type="reset"]';

	/**
	 * Makes an item (or its handle) a keyboard drag source: focusable, described by the
	 * instructions, and, for a handle, a named button whose aria-pressed tracks the pick-up.
	 * Attributes it adds are removed again when disabled or destroyed.
	 */
	export function sortableKeyboard(node: HTMLElement, initial: SortableKeyboardOptions) {
		let options = initial;
		let target: HTMLElement | null = null;
		/** Values the target had before we changed them, restored on release */
		const original = new Map<string, string | null>();

		function initialAttr(name: string): string | null {
			if (original.has(name)) return original.get(name) ?? null;
			return target?.getAttribute(name) ?? null;
		}

		function write(name: string, value: string) {
			if (!target) return;
			if (!original.has(name)) original.set(name, target.getAttribute(name));
			if (target.getAttribute(name) !== value) target.setAttribute(name, value);
		}

		function release() {
			if (target) {
				for (const [name, value] of original) {
					if (value === null) target.removeAttribute(name);
					else target.setAttribute(name, value);
				}
			}
			original.clear();
			target = null;
		}

		function sync() {
			const next = options.enabled ? sortableKeyboardTarget(node, options.handle) : null;
			if (next !== target) {
				release();
				target = next;
			}
			if (!target) return;
			if (initialAttr('tabindex') === null && !target.matches(NATIVELY_FOCUSABLE)) {
				write('tabindex', '0');
			}
			const describedby = (initialAttr('aria-describedby') ?? '')
				.split(/\s+/)
				.filter((token) => token && token !== options.describedby);
			describedby.push(options.describedby);
			write('aria-describedby', describedby.join(' '));
			if (target === node) return;

			// A handle is a button: "Move <item>", pressed while the item is picked up.
			write('data-pui-sortable-handle', '');
			const isButton = target.matches(NATIVE_BUTTON);
			const role = initialAttr('role');
			if (!isButton && role === null) write('role', 'button');
			if (
				initialAttr('aria-label') === null &&
				initialAttr('aria-labelledby') === null &&
				!target.innerText?.trim()
			) {
				const label = options.label();
				write('aria-label', label ? `Move ${label}` : 'Move');
			}
			if (isButton || role === null || role === 'button') {
				write('aria-pressed', String(options.grabbed));
			}
		}

		const onKeydown = (e: KeyboardEvent) => {
			if (target && e.target === target) options.onkeydown(e);
		};
		// Refresh the handle's name on focus, in case the item's content changed.
		const onFocusIn = (e: FocusEvent) => {
			if (target && e.target === target) sync();
		};
		const onFocusOut = (e: FocusEvent) => {
			if (target && e.target === target) options.onfocusout(e);
		};
		// A handle rendered (or replaced) after mount
		const observer =
			typeof MutationObserver === 'undefined'
				? null
				: new MutationObserver(() => {
						if (!options.enabled || !options.handle) return;
						if (node.querySelector(options.handle) !== target) sync();
					});

		sync();
		node.addEventListener('keydown', onKeydown);
		node.addEventListener('focusin', onFocusIn);
		node.addEventListener('focusout', onFocusOut);
		observer?.observe(node, { childList: true, subtree: true });

		return {
			update(next: SortableKeyboardOptions) {
				options = next;
				sync();
			},
			destroy() {
				observer?.disconnect();
				node.removeEventListener('keydown', onKeydown);
				node.removeEventListener('focusin', onFocusIn);
				node.removeEventListener('focusout', onFocusOut);
				release();
			}
		};
	}

	/** True for the keys that pick up and drop an item. */
	export function isSortableGrabKey(e: KeyboardEvent): boolean {
		return e.key === ' ' || e.key === 'Enter';
	}
</script>

<script lang="ts" generics="T">
	import { fromAction } from 'svelte/attachments';
	import { tick, untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { draggable, droppable, type DragContext } from '#lib/util/DragDrop.js';
	import { announce } from '#lib/util/Announce.js';

	let {
		items = $bindable(),
		children,
		getKey = sortableIndexKey,
		direction = 'vertical',
		disabled = false,
		handle,
		group = 'default',
		animation = 150,
		onChange,
		class: classes = '',
		as = 'div',
		reorder = 'live',
		autoScroll = true,
		itemLabel,
		instructions,
		keyboard = true
	}: SortableProps<T> = $props();

	const itemTag = $derived(sortableItemTag(as));

	const uid = $props.id();
	const instructionsId = `${uid}-instructions`;
	const instructionsText = $derived(
		instructions ??
			`To reorder, press Space or Enter to pick up the item, then use the ${
				direction === 'vertical' ? 'Up and Down' : 'Left and Right'
			} arrow keys to move it. Press Space or Enter to drop it, or Escape to cancel.`
	);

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

	// --- Keyboard reordering ---
	// Space/Enter picks the focused item up, arrow keys (Home/End) move it, Space/Enter drops it
	// and Escape puts it back. Moves are applied as they happen (in both `reorder` modes) and
	// onChange fires once on drop, like a pointer drag.

	/** Index of the item picked up with the keyboard */
	let grabbedIndex = $state<number | null>(null);
	/** The picked-up item and its key, to follow it when `items` changes */
	let grabbedItem: T | undefined;
	let grabbedKey: string | number = '';
	let keyboardSnapshot: T[] | null = null;
	let keyboardStart = 0;
	/** The order as the last keyboard step left it, to tell outside changes from our own */
	let keyboardOrder: T[] = [];
	let keyboardLabel = '';
	/** Set while a move re-renders the list, so the focus it drops doesn't count as leaving. */
	let keyboardBusy = false;

	function itemElements(): HTMLElement[] {
		return container
			? Array.from(container.querySelectorAll<HTMLElement>(':scope > .pui-sortable-item'))
			: [];
	}

	function labelAt(index: number, el?: HTMLElement): string {
		if (itemLabel) return itemLabel(items[index], index);
		const node = el ?? itemElements()[index];
		return (node && sortableItemText(node)) || `Item ${index + 1}`;
	}

	function position(index: number) {
		return `position ${index + 1} of ${items.length}`;
	}

	async function focusItem(index: number) {
		await tick();
		const el = itemElements()[index];
		if (el) sortableKeyboardTarget(el, handle)?.focus();
		keyboardBusy = false;
	}

	function keyboardChanged(): boolean {
		const snapshot = keyboardSnapshot;
		return !!snapshot && items.some((item, idx) => item !== snapshot[idx]);
	}

	function keyboardGrab(index: number) {
		keyboardLabel = labelAt(index);
		grabbedItem = items[index];
		grabbedKey = getKey(items[index], index);
		keyboardSnapshot = items.slice();
		keyboardOrder = keyboardSnapshot;
		keyboardStart = index;
		grabbedIndex = index;
		announce(`Picked up ${keyboardLabel}. Position ${index + 1} of ${items.length}.`);
	}

	function keyboardMove(to: number) {
		const from = grabbedIndex;
		if (from === null) return;
		const target = Math.max(0, Math.min(items.length - 1, to));
		if (target === from) {
			announce(`${keyboardLabel} is at ${position(from)}.`);
			return;
		}
		const next = items.slice();
		const [moved] = next.splice(from, 1);
		next.splice(target, 0, moved);
		keyboardBusy = true;
		keyboardOrder = next;
		items = next;
		grabbedIndex = target;
		focusItem(target);
		announce(`${keyboardLabel} moved to ${position(target)}.`);
	}

	function keyboardDrop() {
		const at = grabbedIndex;
		if (at === null) return;
		const changed = keyboardChanged();
		grabbedIndex = null;
		grabbedItem = undefined;
		keyboardSnapshot = null;
		if (changed) onChange?.(items);
		announce(`${keyboardLabel} dropped at ${position(at)}.`);
	}

	function keyboardCancel() {
		if (grabbedIndex === null) return;
		const snapshot = keyboardSnapshot;
		const changed = keyboardChanged();
		grabbedIndex = null;
		grabbedItem = undefined;
		keyboardSnapshot = null;
		if (snapshot && changed) {
			keyboardBusy = true;
			items = snapshot;
			focusItem(keyboardStart);
		}
		announce(`Move cancelled. ${keyboardLabel} is back at ${position(keyboardStart)}.`);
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
			keyboardMove(e.key === 'Home' ? 0 : items.length - 1);
		} else {
			const rtl = !!container && getComputedStyle(container).direction === 'rtl';
			const step = sortableArrowStep(e.key, direction, rtl);
			if (step) {
				e.preventDefault();
				keyboardMove(grabbedIndex + step);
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
	// refresh, a consumer's own move); end the pick-up if it was removed, or if keyboard
	// reordering is turned off.
	$effect.pre(() => {
		const list = items.slice();
		const active = keyboard && !disabled;
		untrack(() => {
			if (grabbedIndex === null) return;
			const at = sortableFindItem(list, grabbedItem as T, grabbedIndex, getKey, grabbedKey);
			if (at >= 0) {
				grabbedIndex = at;
				const outside =
					list.length !== keyboardOrder.length || list.some((it, i) => it !== keyboardOrder[i]);
				if (outside) {
					// Someone else changed the order: Escape returns to it, and the drop compares with it.
					keyboardSnapshot = list;
					keyboardOrder = list;
					keyboardStart = at;
				}
				if (!active) keyboardDrop();
				return;
			}
			grabbedIndex = null;
			grabbedItem = undefined;
			keyboardSnapshot = null;
		});
	});
</script>

<svelte:element
	this={as}
	bind:this={container}
	class={[
		`pui-sortable ${direction} ${classes}`,
		{ 'is-list': as === 'ul' || as === 'ol', 'is-table': as === 'tbody' }
	]}
	role={as === 'div' ? 'list' : undefined}
	{@attach fromAction(sortableInstructions, () => ({ id: instructionsId, text: instructionsText }))}
	{@attach fromAction(droppable, () => ({
		accepts: TYPE,
		canDrop: (ctx) => isOwnDrag(ctx as DragContext<SortablePayload>),
		onDragOver: (ctx, e) => handleDragOver(e, ctx as DragContext<SortablePayload>),
		onDragLeave: () => {
			dropSlot = null;
		},
		onDrop: (ctx) => handleDrop(ctx as DragContext<SortablePayload>)
	}))}
>
	{#each items as item, i (getKey(item, i))}
		<svelte:element
			this={itemTag}
			class={[
				'pui-sortable-item',
				{
					'is-dragging': draggingIndex === i,
					'is-grabbed': grabbedIndex === i,
					'drop-before': markerSlot === i,
					'drop-after': markerSlot === items.length && i === items.length - 1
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
				payload: { sortableId: SORTABLE_ID, index: i } satisfies SortablePayload,
				type: TYPE,
				source: SORTABLE_ID,
				disabled,
				handle,
				autoScroll,
				onDragStart: () => {
					if (grabbedIndex !== null) keyboardDrop();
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
			}))}
		>
			{@render children(item, i, draggingIndex === i || grabbedIndex === i)}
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

	.pui-sortable-item:focus-visible,
	.pui-sortable-item :global([data-pui-sortable-handle]:focus-visible) {
		outline: 0.125rem solid var(--ui-focus-color);
		outline-offset: 2px;
	}

	/* Picked up with the keyboard */
	.pui-sortable-item.is-grabbed {
		outline: 0.125rem dashed var(--ui-focus-color);
		outline-offset: 2px;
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
