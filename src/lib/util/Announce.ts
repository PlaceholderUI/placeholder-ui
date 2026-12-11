/**
 * Screen reader announcements through shared, visually hidden live regions.
 *
 * ```ts
 * announce('3 results');
 * announce('Upload failed', 'assertive');
 * ```
 *
 * One region per politeness is created on first use and reused. While a modal `<dialog>` is
 * open the region moves into it, because content outside a modal dialog is inert and its
 * live regions are not read.
 */

export type AnnouncePoliteness = 'polite' | 'assertive';

const regions = new Map<AnnouncePoliteness, HTMLElement>();
const pending = new Map<AnnouncePoliteness, () => void>();

/** Visually hidden without depending on the library stylesheet being loaded. */
const HIDDEN_STYLE =
	'position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;' +
	'clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;';

function createRegion(politeness: AnnouncePoliteness): HTMLElement {
	const region = document.createElement('div');
	// role="status" implies polite; the assertive region uses aria-live alone, as role="alert"
	// makes some screen readers read the message twice
	if (politeness === 'polite') region.setAttribute('role', 'status');
	region.setAttribute('aria-live', politeness);
	region.setAttribute('aria-atomic', 'true');
	region.setAttribute('data-ui-announcer', politeness);
	region.setAttribute('style', HIDDEN_STYLE);
	return region;
}

/** The innermost open modal dialog, else `document.body`. */
function container(): HTMLElement {
	let modals: NodeListOf<HTMLDialogElement> | null = null;
	try {
		modals = document.querySelectorAll<HTMLDialogElement>('dialog:modal');
	} catch {
		// :modal not supported
	}
	return modals && modals.length > 0 ? modals[modals.length - 1] : document.body;
}

function nextFrame(callback: () => void): () => void {
	if (typeof requestAnimationFrame === 'function') {
		const id = requestAnimationFrame(callback);
		return () => cancelAnimationFrame(id);
	}
	const id = setTimeout(callback, 16);
	return () => clearTimeout(id);
}

/**
 * Read `message` to screen reader users without moving focus.
 *
 * The region is cleared first and the text is set on the next frame, so announcing the same
 * message twice is read twice. A newer message for the same politeness replaces one that has
 * not been set yet. Does nothing during SSR.
 *
 * @param message Text to read. An empty string clears the region.
 * @param politeness `'polite'` (default) waits for the screen reader to finish speaking;
 * `'assertive'` interrupts it, so keep it for errors and other urgent messages.
 */
export function announce(message: string, politeness: AnnouncePoliteness = 'polite'): void {
	if (typeof document === 'undefined' || !document.body) return;

	let region = regions.get(politeness);
	if (!region) {
		region = createRegion(politeness);
		regions.set(politeness, region);
	}
	const parent = container();
	if (region.parentElement !== parent) parent.appendChild(region);

	pending.get(politeness)?.();
	region.textContent = '';
	if (!message) {
		pending.delete(politeness);
		return;
	}
	const target = region;
	pending.set(
		politeness,
		nextFrame(() => {
			pending.delete(politeness);
			target.textContent = message;
		})
	);
}
