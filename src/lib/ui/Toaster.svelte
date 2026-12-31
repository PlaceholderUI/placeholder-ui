<script lang="ts" module>
	import type { ToasterProps as SonnerToasterProps } from 'svelte-sonner';

	/**
	 * Props for the toast host. Every svelte-sonner `Toaster` option passes straight through
	 * (`position`, `duration`, `offset`, `closeButton`, `expand`, `visibleToasts`, `gap`,
	 * `toastOptions`, ...). `theme` defaults to the library's light/dark state and `richColors`
	 * to `true`.
	 */
	export type ToasterProps = SonnerToasterProps;

	/**
	 * Modal dialogs open on the page, oldest first. A modal dialog makes everything outside it
	 * inert, so toasts are moved into the topmost one while it is open (see `followModals`).
	 */
	function openModals(): HTMLDialogElement[] {
		return Array.from(document.querySelectorAll('dialog')).filter((dialog) => {
			try {
				return dialog.matches(':modal');
			} catch {
				return dialog.open;
			}
		});
	}
</script>

<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { themeState } from '#lib/theme.svelte.js';
	import { supportsPopover, topLayer } from '#lib/util/Floating.js';
	import { Toaster } from 'svelte-sonner';

	let { theme, richColors = true, ...rest }: ToasterProps = $props();

	const resolvedTheme = $derived(theme ?? (themeState.isDarkMode ? 'dark' : 'light'));

	/** Show (or re-show) the host so it is the newest, topmost entry in the top layer. */
	function promote(host: HTMLElement) {
		if (!supportsPopover() || !host.isConnected) return;
		try {
			if (host.matches(':popover-open')) host.hidePopover();
			host.showPopover();
		} catch {
			/* not a popover, or not connected */
		}
	}

	/**
	 * Keeps toasts visible and usable while a modal `<dialog>` is open.
	 *
	 * The host is a top-layer popover (`the topLayer attachment`), so it paints above page content. A
	 * modal dialog opened later lands above it in the top layer, and makes everything outside
	 * itself inert — toasts would be hidden behind the backdrop and unclickable. So whenever
	 * the set of open modals changes, the host moves into the topmost modal (which keeps it
	 * interactive) and is re-shown (which puts it back on top), then returns home when the
	 * last modal closes. With no dialog open this does nothing.
	 */
	function followModals(host: HTMLElement) {
		const home = host.parentNode;
		const homeNext = host.nextSibling;
		let current: HTMLDialogElement | null = null;

		function moveTo(target: Node, before: Node | null = null) {
			// Removing a popover from the document hides it, so re-show it after the move.
			target.insertBefore(host, before);
			promote(host);
		}

		function sync() {
			const modals = openModals();
			const top = modals.at(-1) ?? null;
			if (top === current) return;
			current = top;
			if (top) {
				moveTo(top);
			} else if (home?.isConnected) {
				moveTo(home, homeNext?.parentNode === home ? homeNext : null);
			}
		}

		// `open` flips when showModal()/close() run, on any dialog anywhere in the page.
		const observer = new MutationObserver(sync);
		observer.observe(document.body, {
			attributes: true,
			attributeFilter: ['open'],
			subtree: true
		});
		sync();

		return {
			destroy() {
				observer.disconnect();
				// The host may have been moved out of this component's DOM; don't leave it behind.
				if (current) host.remove();
			}
		};
	}

	// Dialog closes when a mousedown reaches the <dialog> element itself (its backdrop).
	// Toasts living inside a dialog must not count as backdrop clicks.
	function stopMousedown(event: MouseEvent) {
		event.stopPropagation();
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="pui-toaster-host"
	{@attach fromAction(topLayer)}
	{@attach fromAction(followModals)}
	onmousedown={stopMousedown}
>
	<Toaster theme={resolvedTheme} {richColors} {...rest} />
</div>
