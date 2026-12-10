/**
 * Low-level drag/drop primitives for the UI library.
 *
 * Two Svelte actions — `draggable` and `droppable` — communicate via a shared
 * in-memory drag context. The HTML5 DnD API's dataTransfer is intentionally NOT
 * used to carry rich payloads (it stringifies and is unreadable during dragover),
 * so the context lives in module scope and any droppable can inspect it.
 */

export interface DragContext<T = unknown> {
	/** Identifier of the source widget — e.g. the Sortable instance id */
	source: string;
	/** Application payload (item, index, ids, etc.) */
	payload: T;
	/** Logical type used by droppables to filter what they accept */
	type: string;
}

let activeDrag: DragContext | null = null;

export function getActiveDrag(): DragContext | null {
	return activeDrag;
}

export interface DraggableOptions<T = unknown> {
	/** Application payload to carry */
	payload: T;
	/** Logical type — droppables filter by this */
	type?: string;
	/** Source widget identifier */
	source?: string;
	/** When true, drag is suppressed */
	disabled?: boolean;
	/** Optional CSS selector — drag only initiates if pointerdown hit this element inside the node */
	handle?: string;
	/** Scroll the nearest scrollable container (or the page) while the pointer is near its edge
	 * during this drag. Default true; pass options to tune it or false to turn it off. */
	autoScroll?: boolean | AutoScrollOptions;
	onDragStart?: (ctx: DragContext<T>, event: DragEvent) => void;
	onDragEnd?: (event: DragEvent) => void;
}

export interface AutoScrollOptions {
	/** Distance from a container's edge, in px, within which scrolling starts (default 48) */
	edge?: number;
	/** Fastest scroll, in px per animation frame, reached at the very edge (default 20) */
	maxSpeed?: number;
}

const DEFAULT_EDGE = 48;
const DEFAULT_MAX_SPEED = 20;

let stopActiveAutoScroll: (() => void) | null = null;

function canScroll(el: Element, axis: 'x' | 'y'): boolean {
	const style = getComputedStyle(el);
	const overflow = axis === 'y' ? style.overflowY : style.overflowX;
	if (overflow !== 'auto' && overflow !== 'scroll' && overflow !== 'overlay') return false;
	return axis === 'y' ? el.scrollHeight > el.clientHeight : el.scrollWidth > el.clientWidth;
}

/** Speed for a pointer `distance` px inside an edge: 0 outside it, ramping up towards the edge. */
function edgeSpeed(distance: number, edge: number, maxSpeed: number): number {
	if (distance >= edge) return 0;
	return Math.ceil(maxSpeed * (1 - Math.max(0, distance) / edge));
}

/**
 * How far to scroll a box (in viewport coordinates) for a pointer at (x, y), limited to the
 * directions it can still scroll in.
 */
function scrollDelta(
	box: { top: number; bottom: number; left: number; right: number },
	scroll: { top: number; left: number; maxTop: number; maxLeft: number },
	x: number,
	y: number,
	edge: number,
	maxSpeed: number
): { dx: number; dy: number } {
	let dx = 0;
	let dy = 0;
	if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
		if (scroll.top > 0) dy -= edgeSpeed(y - box.top, edge, maxSpeed);
		if (scroll.top < scroll.maxTop) dy += edgeSpeed(box.bottom - y, edge, maxSpeed);
		if (scroll.left > 0) dx -= edgeSpeed(x - box.left, edge, maxSpeed);
		if (scroll.left < scroll.maxLeft) dx += edgeSpeed(box.right - x, edge, maxSpeed);
	}
	return { dx, dy };
}

/**
 * Scrolls while a drag hovers near an edge: the innermost scrollable ancestor of the element
 * under the pointer that can still move that way, else the page. Runs until the returned stop
 * function is called, or the drag visibly ends (drop, or mouse events resume).
 */
function startAutoScroll(options: AutoScrollOptions = {}): () => void {
	stopActiveAutoScroll?.();
	const edge = options.edge ?? DEFAULT_EDGE;
	const maxSpeed = options.maxSpeed ?? DEFAULT_MAX_SPEED;
	let x = -1;
	let y = -1;
	let frame = 0;

	const onDragOver = (e: DragEvent) => {
		x = e.clientX;
		y = e.clientY;
	};
	// Leaving the window: stop rather than keep scrolling from the last position at the edge.
	const onDragLeave = (e: DragEvent) => {
		if (!e.relatedTarget) x = y = -1;
	};
	// Mouse events are suppressed during a drag; one with no button held means it has ended.
	const onMouseMove = (e: MouseEvent) => {
		if (e.buttons === 0) stop();
	};

	function step() {
		frame = requestAnimationFrame(step);
		if (x < 0 || y < 0) return;

		for (let el = document.elementFromPoint(x, y); el; el = el.parentElement) {
			if (el === document.body || el === document.documentElement) break;
			const scrollsY = canScroll(el, 'y');
			const scrollsX = canScroll(el, 'x');
			if (!scrollsY && !scrollsX) continue;
			const rect = el.getBoundingClientRect();
			const { dx, dy } = scrollDelta(
				{
					top: Math.max(rect.top, 0),
					bottom: Math.min(rect.bottom, window.innerHeight),
					left: Math.max(rect.left, 0),
					right: Math.min(rect.right, window.innerWidth)
				},
				{
					top: scrollsY ? el.scrollTop : 0,
					left: scrollsX ? el.scrollLeft : 0,
					maxTop: scrollsY ? el.scrollHeight - el.clientHeight : 0,
					maxLeft: scrollsX ? el.scrollWidth - el.clientWidth : 0
				},
				x,
				y,
				edge,
				maxSpeed
			);
			if (dx || dy) {
				el.scrollBy(dx, dy);
				return;
			}
		}

		const page = document.scrollingElement ?? document.documentElement;
		const { dx, dy } = scrollDelta(
			{ top: 0, bottom: window.innerHeight, left: 0, right: window.innerWidth },
			{
				top: page.scrollTop,
				left: page.scrollLeft,
				maxTop: page.scrollHeight - page.clientHeight,
				maxLeft: page.scrollWidth - page.clientWidth
			},
			x,
			y,
			edge,
			maxSpeed
		);
		if (dx || dy) window.scrollBy(dx, dy);
	}

	function stop() {
		cancelAnimationFrame(frame);
		document.removeEventListener('dragover', onDragOver, true);
		document.removeEventListener('dragleave', onDragLeave, true);
		document.removeEventListener('drop', stop, true);
		document.removeEventListener('mousemove', onMouseMove, true);
		if (stopActiveAutoScroll === stop) stopActiveAutoScroll = null;
	}

	document.addEventListener('dragover', onDragOver, true);
	document.addEventListener('dragleave', onDragLeave, true);
	// A source removed from the DOM mid-drag (e.g. moved to another list) never fires dragend,
	// so also stop on drop and once ordinary mouse events resume after the drag.
	document.addEventListener('drop', stop, true);
	document.addEventListener('mousemove', onMouseMove, true);
	frame = requestAnimationFrame(step);
	stopActiveAutoScroll = stop;
	return stop;
}

/**
 * The element the browser chose as the drag source: the nearest draggable ancestor
 * of the event target. Drag events bubble, so a draggable's listeners also receive
 * events from drags that started on a nested draggable — those are not ours to
 * claim (that would overwrite the shared drag context) or cancel via preventDefault.
 * Native draggables without the attribute (img, a[href]) resolve to their host node,
 * so dragging those still starts the host item's drag.
 */
function dragSourceOf(e: DragEvent): Element | null {
	const target = e.target as Element | null;
	return target?.closest?.('[draggable="true"]') ?? null;
}

export function draggable<T>(node: HTMLElement, opts: DraggableOptions<T>) {
	let options = opts;
	let handleActive = !options.handle;

	function onPointerDown(e: PointerEvent) {
		if (!options.handle) {
			handleActive = true;
			return;
		}
		const target = e.target as HTMLElement | null;
		handleActive = !!target?.closest(options.handle);
	}

	function onDragStart(e: DragEvent) {
		if (dragSourceOf(e) !== node) return;
		if (options.disabled || !handleActive) {
			e.preventDefault();
			return;
		}
		const ctx: DragContext<T> = {
			source: options.source ?? '',
			payload: options.payload,
			type: options.type ?? 'default'
		};
		activeDrag = ctx as DragContext;
		if (e.dataTransfer) {
			e.dataTransfer.effectAllowed = 'move';
			// Firefox requires data to be set to initiate drag
			try {
				e.dataTransfer.setData('text/plain', '');
			} catch {
				/* ignore */
			}
		}
		node.classList.add('pui-dragging');
		if (options.autoScroll !== false) {
			startAutoScroll(typeof options.autoScroll === 'object' ? options.autoScroll : undefined);
		}
		options.onDragStart?.(ctx, e);
	}

	function onDragEnd(e: DragEvent) {
		if (dragSourceOf(e) !== node) return;
		node.classList.remove('pui-dragging');
		stopActiveAutoScroll?.();
		options.onDragEnd?.(e);
		activeDrag = null;
	}

	node.setAttribute('draggable', 'true');
	node.addEventListener('pointerdown', onPointerDown);
	node.addEventListener('dragstart', onDragStart);
	node.addEventListener('dragend', onDragEnd);

	return {
		update(next: DraggableOptions<T>) {
			options = next;
			if (!options.handle) handleActive = true;
		},
		destroy() {
			node.removeEventListener('pointerdown', onPointerDown);
			node.removeEventListener('dragstart', onDragStart);
			node.removeEventListener('dragend', onDragEnd);
		}
	};
}

export interface DroppableOptions<T = unknown> {
	/** Accept only these logical types. Omit to accept any active drag. */
	accepts?: string | string[];
	/** Custom predicate — return false to ignore the active drag */
	canDrop?: (ctx: DragContext<T>) => boolean;
	disabled?: boolean;
	onDragEnter?: (ctx: DragContext<T>, event: DragEvent) => void;
	onDragOver?: (ctx: DragContext<T>, event: DragEvent) => void;
	onDragLeave?: (ctx: DragContext<T>, event: DragEvent) => void;
	onDrop?: (ctx: DragContext<T>, event: DragEvent) => void;
}

export function droppable<T>(node: HTMLElement, opts: DroppableOptions<T>) {
	let options = opts;
	let depth = 0;

	function shouldAccept(): boolean {
		if (!activeDrag || options.disabled) return false;
		if (options.accepts) {
			const list = Array.isArray(options.accepts) ? options.accepts : [options.accepts];
			if (!list.includes(activeDrag.type)) return false;
		}
		if (options.canDrop && !options.canDrop(activeDrag as DragContext<T>)) return false;
		return true;
	}

	function onDragEnter(e: DragEvent) {
		if (!shouldAccept()) return;
		depth++;
		e.preventDefault();
		if (depth === 1) {
			node.classList.add('pui-drop-over');
			options.onDragEnter?.(activeDrag as DragContext<T>, e);
		}
	}

	function onDragOver(e: DragEvent) {
		if (!shouldAccept()) return;
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
		options.onDragOver?.(activeDrag as DragContext<T>, e);
	}

	function onDragLeave(e: DragEvent) {
		if (!shouldAccept()) return;
		depth--;
		if (depth <= 0) {
			depth = 0;
			node.classList.remove('pui-drop-over');
			options.onDragLeave?.(activeDrag as DragContext<T>, e);
		}
	}

	function onDrop(e: DragEvent) {
		if (!shouldAccept()) return;
		e.preventDefault();
		e.stopPropagation();
		depth = 0;
		node.classList.remove('pui-drop-over');
		const ctx = activeDrag as DragContext<T>;
		options.onDrop?.(ctx, e);
	}

	node.addEventListener('dragenter', onDragEnter);
	node.addEventListener('dragover', onDragOver);
	node.addEventListener('dragleave', onDragLeave);
	node.addEventListener('drop', onDrop);

	return {
		update(next: DroppableOptions<T>) {
			options = next;
		},
		destroy() {
			node.removeEventListener('dragenter', onDragEnter);
			node.removeEventListener('dragover', onDragOver);
			node.removeEventListener('dragleave', onDragLeave);
			node.removeEventListener('drop', onDrop);
		}
	};
}
