<script lang="ts">
	import type { Snippet } from 'svelte';
	import Loader from './Loader.svelte';
	import Icon from '../icon/Icon.svelte';
	import iconCloudUpload from '../icon/cloud-upload.svg?raw';
	import iconDownload from '../icon/download.svg?raw';

	export interface DropzoneProps {
		/**
		 * Show loading state. The dropzone stays focusable (aria-disabled and aria-busy) but ignores
		 * clicks, Enter/Space and drops until loading ends
		 */
		loading?: boolean;
		/** Disable the dropzone without showing the loading state */
		disabled?: boolean;
		/** Allow multiple file selection */
		multiple?: boolean;
		/** Callback when valid files are dropped or selected */
		onFileSubmit: (files: File[]) => void;
		/** Callback with files rejected by accept, maxSize or maxFiles validation */
		onReject?: (files: File[]) => void;
		/** Accepted file types (e.g., "image/*,.pdf") */
		accept?: string;
		/** Maximum file size in bytes */
		maxSize?: number;
		/** Maximum number of files per drop or selection (only applies when multiple) */
		maxFiles?: number;
		/** Icon shown above the label (raw SVG string, defaults to the cloud upload icon) */
		icon?: string;
		/** Icon shown while files are dragged over (raw SVG string, defaults to the download icon) */
		dragOverIcon?: string;
		/** Label text (defaults to "Click to upload or drag and drop") */
		label?: string;
		/** Sublabel text under the label (defaults to a hint built from accept/maxSize) */
		sublabel?: string;
		/** Width override (any CSS width value, defaults to 100%) */
		width?: string;
		/** Height override (any CSS height value) */
		height?: string;
		/** Custom content rendered inside the dropzone instead of the label */
		children?: Snippet;
		/**
		 * Accessible name for the dropzone button. Only needed when custom `children` contain no
		 * text; otherwise the visible label (or the children's text) names the button
		 */
		ariaLabel?: string;
	}

	let {
		loading = false,
		disabled = false,
		multiple = false,
		onFileSubmit,
		onReject,
		accept,
		maxSize,
		maxFiles,
		icon = iconCloudUpload,
		dragOverIcon = iconDownload,
		label,
		sublabel,
		width,
		height,
		children,
		ariaLabel
	}: DropzoneProps = $props();

	const uid = $props.id();
	const labelId = `${uid}-label`;
	const sublabelId = `${uid}-sublabel`;

	let fileInput: HTMLInputElement;
	let button = $state<HTMLButtonElement>();
	/** Loading ignores activation and drops without natively disabling (and so blurring) the button */
	let inactive = $derived(loading || disabled);
	// Counter instead of a boolean: dragleave fires when crossing child elements
	let dragDepth = $state(0);
	let dragOver = $derived(dragDepth > 0 && !inactive);
	let labelText = $derived(
		dragOver ? 'Drop files here' : label || 'Click to upload or drag and drop'
	);
	let iconSvg = $derived(dragOver ? dragOverIcon : icon);
	let sublabelText = $derived.by(() => {
		if (sublabel !== undefined) return sublabel;
		const hints = [];
		if (accept) hints.push(accept);
		if (maxSize) hints.push(`up to ${formatBytes(maxSize)}`);
		return hints.length ? hints.join(' · ') : '';
	});

	// Custom children name the button with their own content. When they hold nothing that can
	// name it (e.g. an icon only), fall back to the label text so the button is never nameless
	let childrenNamed = $state(true);
	$effect(() => {
		if (!button || !children || loading) return;
		const el = button;
		const check = () =>
			(childrenNamed =
				!!el.textContent?.trim() ||
				!!el.querySelector('[aria-label]:not([aria-label=""]), img[alt]:not([alt=""])'));
		check();
		const observer = new MutationObserver(check);
		observer.observe(el, {
			childList: true,
			subtree: true,
			characterData: true,
			attributes: true,
			attributeFilter: ['aria-label', 'alt']
		});
		return () => observer.disconnect();
	});

	let showDefaultContent = $derived(!loading && !children);
	// The default content is named by its visible label span (and described by the sublabel).
	// While loading only the spinner shows, so the label text names the button directly
	let buttonAriaLabel = $derived(
		ariaLabel ||
			(loading || (children && !childrenNamed)
				? label || 'Click to upload or drag and drop'
				: undefined)
	);

	function formatBytes(bytes: number): string {
		if (bytes < 1024) return `${bytes} B`;
		const units = ['KB', 'MB', 'GB'];
		const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length);
		return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(1))} ${units[i - 1]}`;
	}

	function matchesAccept(file: File): boolean {
		if (!accept) return true;
		return accept.split(',').some((token) => {
			const type = token.trim().toLowerCase();
			if (!type) return false;
			if (type === '*/*') return true;
			if (type.startsWith('.')) return file.name.toLowerCase().endsWith(type);
			if (type.endsWith('/*')) return file.type.toLowerCase().startsWith(type.slice(0, -1));
			return file.type.toLowerCase() === type;
		});
	}

	function submitFiles(files: File[]) {
		let accepted = files.filter(
			(file) => matchesAccept(file) && (!maxSize || file.size <= maxSize)
		);
		let rejected = files.filter((file) => !accepted.includes(file));

		const limit = multiple ? maxFiles : 1;
		if (limit && accepted.length > limit) {
			rejected = [...rejected, ...accepted.slice(limit)];
			accepted = accepted.slice(0, limit);
		}

		if (accepted.length) onFileSubmit(accepted);
		if (rejected.length) onReject?.(rejected);
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		dragDepth = 0;
		if (inactive) return;
		const files = event.dataTransfer?.files;
		if (files?.length) submitFiles(Array.from(files));
	}

	function handleDragEnter(event: DragEvent) {
		event.preventDefault();
		dragDepth++;
	}

	function handleDragLeave(event: DragEvent) {
		event.preventDefault();
		dragDepth = Math.max(0, dragDepth - 1);
	}

	function handleDragOver(event: DragEvent) {
		// Always cancel so a file dropped while loading isn't opened by the browser
		event.preventDefault();
		if (inactive && event.dataTransfer) event.dataTransfer.dropEffect = 'none';
	}

	function handleClick() {
		if (inactive) return;
		fileInput.click();
	}

	function handleInputChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		if (input.files?.length) submitFiles(Array.from(input.files));
		// Reset so selecting the same file again re-fires change
		input.value = '';
	}
</script>

<input
	type="file"
	{multiple}
	{accept}
	onchange={handleInputChange}
	bind:this={fileInput}
	class="hidden"
/>
<button
	type="button"
	class={['dropzone', { dragover: dragOver }]}
	style:width
	style:height
	{disabled}
	aria-disabled={loading && !disabled ? 'true' : undefined}
	aria-busy={loading ? 'true' : undefined}
	aria-label={buttonAriaLabel}
	aria-labelledby={showDefaultContent && !ariaLabel ? labelId : undefined}
	aria-describedby={showDefaultContent && sublabelText ? sublabelId : undefined}
	bind:this={button}
	ondragenter={handleDragEnter}
	ondragover={handleDragOver}
	ondragleave={handleDragLeave}
	ondrop={handleDrop}
	onclick={handleClick}
>
	{#if loading}
		<Loader />
	{:else if children}
		{@render children()}
	{:else}
		<span class="dropzone-content">
			<Icon svg={iconSvg} size="2rem" class="dropzone-icon" />
			<span class="dropzone-label" id={labelId}>{labelText}</span>
			{#if sublabelText}
				<span class="dropzone-sublabel" id={sublabelId}>{sublabelText}</span>
			{/if}
		</span>
	{/if}
</button>

<style>
	.dropzone {
		width: 100%;
		border: 1px dashed var(--border-color);
		padding: 1rem;
		text-align: center;
		cursor: pointer;
		transition: all 0.2s ease-in-out;
		border-radius: var(--ui-radius-lg);
		flex-grow: 1;
		background: var(--paper-body-bg);
		color: var(--text-color);
	}

	.dropzone:hover:not(:disabled, [aria-disabled='true']),
	.dropzone.dragover {
		background: var(--page-bg);
	}

	.dropzone:disabled,
	.dropzone[aria-disabled='true'] {
		cursor: not-allowed;
		opacity: 0.65;
	}

	.dropzone-content {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		height: 100%;
	}

	.dropzone-content :global(.dropzone-icon) {
		opacity: 0.65;
		margin-bottom: 0.25rem;
	}

	.dropzone-label {
		font-weight: 500;
	}

	.dropzone-sublabel {
		font-size: 0.8125rem;
		opacity: 0.65;
	}

	.hidden {
		display: none;
	}
</style>
