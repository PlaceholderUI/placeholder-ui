/**
 * Moves the widget to the end of the application's root element (the child of the body the host app is mounted in) and
 * takes it away again when the widget is destroyed. Every visible part of the widget is position: fixed, which a
 * transformed, filtered or contained ancestor would turn into a position inside that ancestor; at the root no such
 * ancestor is left. The root itself, not the body, keeps the widget under the element Svelte 5 listens on for its
 * delegated events (click, input, keydown, ...), which a node moved outside it would no longer receive.
 */
export function appRootPortal(node: HTMLElement): () => void {
	let root: HTMLElement | null = node.parentElement;
	while (root && root.parentElement && root.parentElement !== document.body)
		root = root.parentElement;
	if (root && root.parentElement === document.body && root !== node.parentElement)
		root.append(node);
	return () => node.remove();
}
