/**
 * Roving tabindex for composite widgets: toolbars, segmented controls, radio-like button
 * groups and chip groups (WAI-ARIA Authoring Practices, "Keyboard Navigation Inside
 * Components").
 *
 * The group is a single Tab stop. Exactly one enabled item has `tabindex="0"`; the others
 * have `tabindex="-1"` and are reached with the arrow keys, Home and End.
 *
 * ```svelte
 * <div role="radiogroup" aria-label="Size" use:rovingFocus={{ items: '[role="radio"]', activateOnFocus: true }}>
 *   {#each sizes as size}
 *     <button role="radio" aria-checked={value === size} onclick={() => (value = size)}>{size}</button>
 *   {/each}
 * </div>
 * ```
 *
 * The action owns `tabindex` on the items: don't set it on them yourself.
 */
import type { ActionReturn } from 'svelte/action';

export type RovingFocusOrientation = 'horizontal' | 'vertical' | 'both';

export interface RovingFocusOptions {
	/** CSS selector for the items inside the node, e.g. `'button'` or `'[role="radio"]'`. */
	items: string;
	/**
	 * Which arrow keys move focus: `'horizontal'` (Left/Right), `'vertical'` (Up/Down) or
	 * `'both'`. Left and Right are swapped in right-to-left text. Default `'horizontal'`.
	 */
	orientation?: RovingFocusOrientation;
	/** Wrap from the last item to the first and back. Default `true`. */
	loop?: boolean;
	/**
	 * Selector for the item that should be the Tab stop when focus enters the group, such as
	 * the checked radio or the selected chip. Pass `''` to always return to the item that was
	 * focused last (toolbars). Default {@link ROVING_FOCUS_ACTIVE_SELECTOR}.
	 */
	activeSelector?: string;
	/**
	 * Click the item that the arrow keys move to, so selection follows focus (radio-group
	 * semantics). Items that already match `activeSelector` are not clicked. Default `false`.
	 */
	activateOnFocus?: boolean;
}

/** Default `activeSelector`: the checked, pressed or selected item. */
export const ROVING_FOCUS_ACTIVE_SELECTOR =
	'[aria-checked="true"],[aria-pressed="true"],[aria-selected="true"]';

/** Attributes that change which items are enabled or visible. */
const STATE_ATTRIBUTES = ['disabled', 'aria-disabled', 'hidden', 'inert'];

/** Nodes that currently run the action, so a nested group's items are left to that group. */
const roots = new WeakSet<Element>();

function isEditable(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	return target.closest('input, textarea, select') !== null;
}

function isDisabled(item: HTMLElement): boolean {
	return (
		item.hasAttribute('disabled') ||
		item.matches(':disabled') ||
		item.getAttribute('aria-disabled') === 'true'
	);
}

/** Attribute names (and `class`) an active selector depends on, for the MutationObserver. */
function selectorAttributes(selector: string): string[] {
	const names = new Set<string>();
	for (const match of selector.matchAll(/\[\s*([\w:-]+)/g)) names.add(match[1].toLowerCase());
	if (/\.[A-Za-z_-]/.test(selector.replace(/\[[^\]]*\]/g, ''))) names.add('class');
	names.delete('tabindex');
	return [...names];
}

/**
 * Svelte action: roving tabindex for the items inside `node`. See the module comment.
 *
 * Keys handled: the arrow keys for the orientation, Home and End. Other keys, key presses
 * with Alt, Ctrl, Meta or Shift held, and key presses in text fields are left alone. Items
 * that are disabled (`disabled` or `aria-disabled="true"`) or hidden are skipped.
 */
export function rovingFocus(
	node: HTMLElement,
	options: RovingFocusOptions
): ActionReturn<RovingFocusOptions> {
	if (typeof document === 'undefined') return {};

	let opts = options;
	let lastFocused: HTMLElement | null = null;
	/** Items whose tabindex the action has set, with the value they had before. */
	const managed = new Map<HTMLElement, string | null>();
	roots.add(node);

	const activeSelector = () => opts.activeSelector ?? ROVING_FOCUS_ACTIVE_SELECTOR;

	/** The items that belong to this group, in DOM order. */
	function allItems(): HTMLElement[] {
		if (!opts.items) return [];
		return Array.from(node.querySelectorAll<HTMLElement>(opts.items)).filter((item) => {
			for (let el = item.parentElement; el; el = el.parentElement) {
				if (el === node) return true;
				if (roots.has(el)) return false;
			}
			return false;
		});
	}

	function isHidden(item: HTMLElement): boolean {
		for (let el: HTMLElement | null = item; el && el !== node; el = el.parentElement) {
			if (el.hidden || el.hasAttribute('inert')) return true;
		}
		return false;
	}

	/**
	 * Items that can take focus. Items that are not rendered (`display: none`) are left out,
	 * unless none are rendered (the whole group is hidden, e.g. in a closed panel), so the
	 * group still has a Tab stop when it is shown.
	 */
	function available(items: HTMLElement[]): HTMLElement[] {
		const enabled = items.filter((item) => !isDisabled(item) && !isHidden(item));
		const rendered = enabled.filter((item) => item.getClientRects().length > 0);
		return rendered.length > 0 ? rendered : enabled;
	}

	function itemFor(target: EventTarget | null, items: HTMLElement[]): HTMLElement | null {
		if (!(target instanceof Node)) return null;
		return items.find((item) => item === target || item.contains(target)) ?? null;
	}

	function setTabIndex(item: HTMLElement, value: '0' | '-1') {
		if (!managed.has(item)) managed.set(item, item.getAttribute('tabindex'));
		if (item.getAttribute('tabindex') !== value) item.setAttribute('tabindex', value);
	}

	function restore(item: HTMLElement) {
		const original = managed.get(item);
		managed.delete(item);
		if (original === null || original === undefined) item.removeAttribute('tabindex');
		else item.setAttribute('tabindex', original);
	}

	/**
	 * Give the Tab stop to the focused item while focus is inside the group (so Shift+Tab
	 * leaves the group), else to the active item, else the item focused last, else the first.
	 */
	function sync(focusedOverride?: Element | null) {
		const items = allItems();
		const enabled = available(items);
		const focused =
			focusedOverride === undefined ? itemFor(document.activeElement, items) : focusedOverride;
		const selector = activeSelector();

		let stop: HTMLElement | null = null;
		// A focused item keeps the Tab stop even if it was just made aria-disabled
		if (focused instanceof HTMLElement && items.includes(focused)) stop = focused;
		if (!stop && selector) stop = enabled.find((item) => item.matches(selector)) ?? null;
		if (!stop && lastFocused && enabled.includes(lastFocused)) stop = lastFocused;
		if (!stop) stop = enabled[0] ?? null;

		for (const item of items) setTabIndex(item, item === stop ? '0' : '-1');
		for (const item of [...managed.keys()]) if (!items.includes(item)) restore(item);
	}

	function onFocusIn(event: FocusEvent) {
		const item = itemFor(event.target, allItems());
		if (item) lastFocused = item;
		sync(item);
	}

	function onFocusOut(event: FocusEvent) {
		const next = event.relatedTarget;
		if (next instanceof Node && node.contains(next)) return;
		sync(null);
	}

	function onKeyDown(event: KeyboardEvent) {
		if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
		if (event.shiftKey || isEditable(event.target)) return;

		const orientation = opts.orientation ?? 'horizontal';
		const horizontal = orientation !== 'vertical';
		const vertical = orientation !== 'horizontal';
		const rtl = horizontal && getComputedStyle(node).direction === 'rtl';

		let step: 1 | -1 | 'first' | 'last';
		switch (event.key) {
			case 'ArrowRight':
				if (!horizontal) return;
				step = rtl ? -1 : 1;
				break;
			case 'ArrowLeft':
				if (!horizontal) return;
				step = rtl ? 1 : -1;
				break;
			case 'ArrowDown':
				if (!vertical) return;
				step = 1;
				break;
			case 'ArrowUp':
				if (!vertical) return;
				step = -1;
				break;
			case 'Home':
				step = 'first';
				break;
			case 'End':
				step = 'last';
				break;
			default:
				return;
		}

		const items = allItems();
		const current = itemFor(event.target, items);
		if (!current) return;
		const enabled = available(items);
		if (enabled.length === 0) return;
		event.preventDefault();

		let next: HTMLElement | undefined;
		if (step === 'first') next = enabled[0];
		else if (step === 'last') next = enabled[enabled.length - 1];
		else {
			// Walk the full list so moving from a disabled item (still focusable with
			// aria-disabled) continues from its position
			const index = items.indexOf(current);
			const loop = opts.loop ?? true;
			for (let i = 1; i <= items.length; i++) {
				let candidate = index + step * i;
				if (candidate < 0 || candidate >= items.length) {
					if (!loop) break;
					candidate = (candidate + items.length) % items.length;
				}
				if (enabled.includes(items[candidate])) {
					next = items[candidate];
					break;
				}
			}
		}
		if (!next || next === current) return;

		lastFocused = next;
		sync(next);
		next.focus();
		const selector = activeSelector();
		if (opts.activateOnFocus && !(selector && next.matches(selector))) next.click();
	}

	let observer: MutationObserver | null = null;
	function observe() {
		observer?.disconnect();
		if (typeof MutationObserver === 'undefined') return;
		observer = new MutationObserver(() => sync());
		observer.observe(node, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: [...new Set([...STATE_ATTRIBUTES, ...selectorAttributes(activeSelector())])]
		});
	}

	node.addEventListener('keydown', onKeyDown);
	node.addEventListener('focusin', onFocusIn);
	node.addEventListener('focusout', onFocusOut);
	observe();
	sync();

	return {
		update(newOptions: RovingFocusOptions) {
			opts = newOptions;
			observe();
			sync();
		},
		destroy() {
			node.removeEventListener('keydown', onKeyDown);
			node.removeEventListener('focusin', onFocusIn);
			node.removeEventListener('focusout', onFocusOut);
			observer?.disconnect();
			observer = null;
			for (const item of [...managed.keys()]) restore(item);
			roots.delete(node);
			lastFocused = null;
		}
	};
}
