<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Dialog from './Dialog.svelte';
	import type { ButtonVariant } from './ButtonVariant.js';

	export interface ConfirmDialogProps {
		/** Whether the dialog is visible (bindable) */
		show: boolean;
		/** Dialog title displayed in the header */
		title?: string | undefined;
		/**
		 * Plain-text body. Ignored when `children` is provided, so pass a snippet
		 * for richer content.
		 */
		message?: string | undefined;
		/** Label for the confirming button */
		okText?: string;
		/** Label for the dismissing button */
		cancelText?: string;
		/** Visual variant of the confirming button (use `danger` for destructive actions) */
		okVariant?: ButtonVariant;
		/** Visual variant of the dismissing button */
		cancelVariant?: ButtonVariant;
		/** Icon shown on the left of the confirming button */
		okSvg?: string;
		/** Disable the confirming button (e.g. while a form is invalid) */
		okDisabled?: boolean;
		/** Hide the Cancel button entirely, leaving an acknowledgement-style dialog */
		hideCancel?: boolean;
		/**
		 * Which button receives focus when the dialog opens. Defaults to the
		 * confirming button, or to Cancel when `okVariant` is a danger variant so
		 * a stray Enter cannot trigger a destructive action.
		 */
		initialFocus?: 'ok' | 'cancel' | 'none';
		/**
		 * Called when OK is pressed. Returning a promise puts the OK button into a
		 * loading state and keeps the dialog open until it settles. Return `false`
		 * (or resolve to `false`) to keep the dialog open.
		 */
		onConfirm?: () => void | boolean | Promise<void | boolean>;
		/** Called when the dialog is dismissed via Cancel, the close icon, Escape or the backdrop */
		onCancel?: () => void;
		/** Allow closing by clicking backdrop or pressing Escape */
		allowImplicitClose?: boolean;
		/** Size preset for the dialog width */
		size?: 'md' | 'lg' | 'xl' | 'full';
		/**
		 * ARIA role of the dialog. Defaults to `alertdialog`, so screen readers read the message
		 * as soon as it opens; use `dialog` when the body is a form rather than a question
		 */
		role?: 'dialog' | 'alertdialog';
		/** Additional CSS classes passed through to the dialog */
		class?: string;
		/** Custom body content; overrides `message` */
		children?: Snippet;
	}

	let {
		show = $bindable(false),
		title = undefined,
		message = undefined,
		okText = 'Save',
		cancelText = 'Cancel',
		okVariant = 'primary',
		cancelVariant = 'secondary',
		okSvg = undefined,
		okDisabled = false,
		hideCancel = false,
		initialFocus = undefined,
		onConfirm = undefined,
		onCancel = undefined,
		allowImplicitClose = true,
		size = 'md',
		role = 'alertdialog',
		class: classes = '',
		children
	}: ConfirmDialogProps = $props();

	const uid = $props.id();
	const messageId = `${uid}-message`;

	let loading = $state(false);
	let footerElement: HTMLDivElement | undefined = $state(undefined);
	const hasMessage = $derived(!!children || !!message);

	// Track whether the close was the result of OK so the cancel callback only
	// fires for genuine dismissals (Cancel button, close icon, Escape, backdrop)
	let confirmed = false;
	let wasOpen = false;

	const resolvedFocus = $derived(
		initialFocus ?? (okVariant.startsWith('danger') && !hideCancel ? 'cancel' : 'ok')
	);

	function initialButton(): HTMLButtonElement | null {
		if (resolvedFocus === 'none' || !footerElement) return null;
		return footerElement.querySelector<HTMLButtonElement>(
			`.confirm-dialog-${resolvedFocus} button`
		);
	}

	// showModal() focuses the first [autofocus] descendant, so marking the initial button
	// ahead of time lets the dialog open with focus already there. Moving focus a frame later
	// would make screen readers announce the close icon first, then the button
	$effect(() => {
		if (!footerElement) return;
		// Re-run when the Cancel button is added or removed
		void hideCancel;
		const target = initialButton();
		for (const button of footerElement.querySelectorAll('button')) {
			button.autofocus = button === target;
		}
	});

	$effect(() => {
		if (show && !wasOpen) {
			wasOpen = true;
			confirmed = false;
			loading = false;
			ensureInitialFocus();
		} else if (!show && wasOpen) {
			wasOpen = false;
			loading = false;
			if (!confirmed) onCancel?.();
		}
	});

	function ensureInitialFocus() {
		if (resolvedFocus === 'none') return;
		// Fallback only: autofocus normally handles this. If the dialog opened before the
		// attribute was set (e.g. `show` true on mount), move focus once it is open
		requestAnimationFrame(() => {
			const target = initialButton();
			if (!target || document.activeElement === target) return;
			if (footerElement?.contains(document.activeElement)) return;
			target.focus();
		});
	}

	async function handleConfirm() {
		if (loading) return;
		let result: void | boolean;
		try {
			const pending = onConfirm?.();
			if (pending instanceof Promise) {
				loading = true;
				result = await pending;
			} else {
				result = pending;
			}
		} finally {
			loading = false;
		}
		if (result === false) return;
		confirmed = true;
		show = false;
	}

	function handleCancel() {
		if (loading) return;
		show = false;
	}
</script>

<Dialog
	bind:show
	{title}
	{size}
	class={classes}
	{role}
	ariaDescribedby={hasMessage ? messageId : undefined}
	allowImplicitClose={allowImplicitClose && !loading}
>
	<!-- Described by the dialog so the question is read when it opens; `display: contents`
	     keeps the body's flex layout exactly as if the content were not wrapped -->
	<div id={messageId} class="confirm-dialog-content">
		{#if children}
			{@render children()}
		{:else if message}
			<p class="confirm-dialog-message">{message}</p>
		{/if}
	</div>
	{#snippet footer()}
		<div class="confirm-dialog-actions" bind:this={footerElement}>
			{#if !hideCancel}
				<span class="confirm-dialog-cancel">
					<!-- While OK is busy, Cancel stays focusable (native disabled would drop focus
					     to <body>) and handleCancel ignores it; `is-loading` gives Button's dimmed look -->
					<Button
						variant={cancelVariant}
						class={loading ? 'is-loading' : ''}
						aria-disabled={loading ? 'true' : undefined}
						onclick={handleCancel}
					>
						{cancelText}
					</Button>
				</span>
			{/if}
			<span class="confirm-dialog-ok">
				<Button
					variant={okVariant}
					svg={okSvg}
					{loading}
					disabled={okDisabled}
					onclick={handleConfirm}
				>
					{okText}
				</Button>
			</span>
		</div>
	{/snippet}
</Dialog>

<style>
	.confirm-dialog-content {
		display: contents;
	}

	/* Dialog trims the outer margins of its body content; repeat that one level down
	   because the content now sits inside this wrapper */
	.confirm-dialog-content > :global(:first-child > :first-child) {
		margin-top: 0;
	}

	.confirm-dialog-content > :global(:last-child > :last-child) {
		margin-bottom: 0;
	}

	.confirm-dialog-message {
		margin: 0;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.confirm-dialog-actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
	}

	.confirm-dialog-cancel,
	.confirm-dialog-ok {
		display: contents;
	}
</style>
