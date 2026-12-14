// The addresses the chat turns into links. The model's answer and the suggested resources are free text, so only these
// forms become an href; anything else (javascript:, data:, ...) stays text.

const LINKABLE_PREFIXES = ['/', 'http://', 'https://', 'mailto:'];

/** True for an address that starts with /, http://, https:// or mailto: (case-sensitive). */
export function isLinkableUrl(url: string): boolean {
	return LINKABLE_PREFIXES.some((prefix) => url.startsWith(prefix));
}

/**
 * The href of a suggested resource, or null when it may not be a link. The prefixes are compared ignoring case; an
 * empty address names the current page.
 */
export function promotionHref(url: string | null | undefined): string | null {
	if (url === null || url === undefined || url === '') return '';
	const lowered = url.toLowerCase();
	return LINKABLE_PREFIXES.some((prefix) => lowered.startsWith(prefix)) ? url : null;
}

/**
 * True when a click on a link inside the chat is a plain activation the host may take over: the main button, no
 * modifier key, not already handled.
 */
export function isPlainClick(event: MouseEvent): boolean {
	return (
		!event.defaultPrevented &&
		event.button === 0 &&
		!event.metaKey &&
		!event.ctrlKey &&
		!event.shiftKey &&
		!event.altKey
	);
}
