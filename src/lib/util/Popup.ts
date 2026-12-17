/**
 * Shared behaviour for popups opened from a trigger: popovers, menus and pickers.
 *
 * - `dismissable` closes the popup on Escape or on a pointer press outside it.
 * - `manageFocus` / `focusReturn` move focus into the popup and give it back to
 *   the opener when the popup closes.
 * - `syncTriggerAria` keeps `aria-expanded` / `aria-controls` / `aria-haspopup`
 *   on the trigger in step with the popup.
 *
 * Positioning against the trigger comes from `floating` in `Floating.ts`.
 *
 * These are public API, exported from the package root and covered by semver: apps can build
 * their own popups on the same popup stack (see "Building your own popups" in the README).
 */
import { tick } from 'svelte';

export type PopupDismissReason = 'escape' | 'outside';

export interface DismissOptions {
	/** Called when the popup should close. */
	onDismiss: (reason: PopupDismissReason) => void;
	/**
	 * Elements that count as part of the popup for outside presses, such as its trigger.
	 * Pressing the trigger is then left to the trigger's own click handler (usually a toggle).
	 */
	ignore?: () => Array<Element | null | undefined>;
	/** Close on Escape. Default true. */
	escape?: boolean;
	/** Close on a pointer press outside the popup. Default true. */
	outside?: boolean;
}

/**
 * Open dismissable popups, oldest first. Escape closes only the most recent one, so a
 * menu opened from inside a popover closes before the popover does.
 */
const stack: HTMLElement[] = [];

/**
 * Svelte action: dismiss a popup on Escape or on an outside pointer press while it is mounted.
 *
 * Escape is handled on `document` in the bubble phase and skipped when an inner handler has
 * already called `preventDefault()` (a Select inside a popover closes its own list first) or
 * stopped propagation. Handling it calls `preventDefault()`, so a surrounding modal Dialog
 * stays open.
 */
export function dismissable(node: HTMLElement, options: DismissOptions) {
	let opts = options;
	stack.push(node);

	const onKey = (event: KeyboardEvent) => {
		if (event.key !== 'Escape' || event.defaultPrevented || opts.escape === false) return;
		if (stack[stack.length - 1] !== node) return;
		event.preventDefault();
		opts.onDismiss('escape');
	};

	const onPointer = (event: PointerEvent) => {
		if (opts.outside === false) return;
		const path = event.composedPath();
		if (path.includes(node)) return;
		const ignored = opts.ignore?.() ?? [];
		if (ignored.some((el) => el && path.includes(el))) return;
		// A press inside a popup opened later (a menu from inside this popover) is not outside.
		const index = stack.indexOf(node);
		if (stack.slice(index + 1).some((el) => path.includes(el))) return;
		opts.onDismiss('outside');
	};

	document.addEventListener('keydown', onKey);
	document.addEventListener('pointerdown', onPointer, true);

	return {
		update(next: DismissOptions) {
			opts = next;
		},
		destroy() {
			const index = stack.indexOf(node);
			if (index >= 0) stack.splice(index, 1);
			document.removeEventListener('keydown', onKey);
			document.removeEventListener('pointerdown', onPointer, true);
		}
	};
}

export interface PopupFocusOptions {
	/**
	 * Where focus goes back to when the popup closes. Defaults to whatever was focused when
	 * the popup opened (usually its trigger).
	 */
	returnTo?: () => HTMLElement | null | undefined;
	/**
	 * Move focus into the popup when it opens: `true` focuses the first focusable element
	 * (or the popup itself when it has none), a string focuses the first match of that
	 * selector, a function returns the element to focus, `false` leaves focus where it is.
	 * Default `true`.
	 */
	initialFocus?: boolean | string | (() => HTMLElement | null | undefined);
}

const FOCUSABLE =
	'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

/**
 * Move focus into `node` and return a cleanup that hands focus back to the opener. Focus is
 * only given back when it was lost (dropped to `<body>`) or is still inside the popup, so an
 * outside click or Tab that moved focus elsewhere keeps that focus.
 *
 * Call it once the popup is visible (hidden elements cannot take focus), from an `$effect`
 * or through the `focusReturn` action.
 */
export function manageFocus(node: HTMLElement, options: PopupFocusOptions = {}): () => void {
	const previous = options.returnTo?.() ?? document.activeElement;
	const initial = options.initialFocus ?? true;
	let active = true;

	if (initial !== false) {
		void tick().then(() => {
			if (!active || !node.isConnected) return;
			if (node.contains(document.activeElement)) return;
			const target =
				typeof initial === 'function'
					? initial()
					: node.querySelector<HTMLElement>(typeof initial === 'string' ? initial : FOCUSABLE);
			if (target) {
				target.focus({ preventScroll: true });
			} else if (initial === true) {
				if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '-1');
				node.focus({ preventScroll: true });
			}
		});
	}

	return () => {
		active = false;
		const current = document.activeElement;
		const lost = !current || current === document.body || node.contains(current);
		if (lost && previous instanceof HTMLElement && previous.isConnected) {
			previous.focus({ preventScroll: true });
		}
	};
}

/** Svelte action form of `manageFocus`, for popups that are visible as soon as they mount. */
export function focusReturn(node: HTMLElement, options: PopupFocusOptions = {}) {
	const cleanup = manageFocus(node, options);
	return { destroy: cleanup };
}

export interface TriggerAriaState {
	/** Whether the popup is open. */
	expanded: boolean;
	/** Id of the popup element; set as `aria-controls` while it is open. */
	controls?: string;
	/** Kind of popup the trigger opens. */
	haspopup?: 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog' | 'true';
}

/**
 * Write the popup state onto a trigger element the popup does not render itself (an `anchor`
 * element passed in by the app). Returns a cleanup that restores the attributes it changed.
 */
export function syncTriggerAria(node: HTMLElement, state: TriggerAriaState): () => void {
	const names = ['aria-expanded', 'aria-controls', 'aria-haspopup'] as const;
	const saved = names.map((name) => node.getAttribute(name));

	node.setAttribute('aria-expanded', String(state.expanded));
	if (state.expanded && state.controls) node.setAttribute('aria-controls', state.controls);
	else node.removeAttribute('aria-controls');
	if (state.haspopup) node.setAttribute('aria-haspopup', state.haspopup);

	return () => {
		names.forEach((name, i) => {
			const value = saved[i];
			if (value === null) node.removeAttribute(name);
			else node.setAttribute(name, value);
		});
	};
}
