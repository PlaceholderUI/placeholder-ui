<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	import FormGroup from '#lib/form/FormGroup.svelte';

	const autoName = `textarea-${crypto.randomUUID()}`;

	/** Props specific to TextArea (the rest of `TextAreaProps` is passed through to the `<textarea>`) */
	export interface TextAreaOwnProps {
		/** HTML name attribute for the textarea (falls back to label, then auto-generated) */
		name?: string;
		/** Label text displayed above the textarea */
		label?: string;
		/** Custom ID for the textarea element (else an `id` passed through, else generated) */
		inputId?: string;
		/** Placeholder text when textarea is empty */
		placeholder?: string;
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/** Auto-focus the textarea on mount */
		autofocus?: boolean;
		/** HTML autocomplete attribute for the input */
		autocomplete?: string;
		/** CSS classes for the FormGroup wrapper */
		groupClass?: string;
		/** Reference to the textarea DOM element (bindable) */
		textboxElement?: HTMLElement;
		/** CSS classes for the textarea element */
		class?: string;
		/** CSS classes for the container element */
		containerClass?: string;
		/** Disable the textarea */
		disabled?: boolean;
		/** Textarea value (bindable) */
		value?: string;
		/** Height of the textarea (e.g., '200px', '10rem') */
		height?: string;
		/** Show error state styling and mark the textarea `aria-invalid` */
		showError?: boolean;
		/** Error message shown below the textarea while `showError` is set (linked with aria-describedby) */
		errorText?: string;
		/** Position of the tooltip */
		tooltipLocation?: 'top' | 'bottom' | 'left' | 'right';
		/** Rich tooltip content using a Svelte snippet */
		tooltipContent?: Snippet;
		/** Tooltip text on hover */
		tooltipText?: string;
		/** Callback when textarea loses focus */
		onblur?: (value: string, e: FocusEvent) => void;
		/** Callback when textarea gains focus */
		onfocus?: (value: string, e: FocusEvent) => void;
		/** Callback when value changes */
		onchange?: (e: Event) => void;
		/** Callback on input event */
		oninput?: (e: Event) => void;
		/** Callback on keydown event */
		onkeydown?: (e: KeyboardEvent) => void;
		/** Callback on keypress event */
		onkeypress?: (e: KeyboardEvent) => void;
		/** Callback on keyup event */
		onkeyup?: (e: KeyboardEvent) => void;
	}

	/**
	 * TextArea props. Any other attribute (`aria-label`, `aria-describedby`, `data-*`, `rows`,
	 * `maxlength`, `readonly`, ...) is passed through to the `<textarea>`.
	 */
	export interface TextAreaProps
		extends
			TextAreaOwnProps,
			Omit<HTMLTextareaAttributes, keyof TextAreaOwnProps | `bind:${string}`> {}

	let {
		name,
		label = '',
		inputId = undefined,
		placeholder = undefined,
		required = false,
		autofocus = false,
		autocomplete = undefined,
		class: classes = '',
		containerClass = '',
		groupClass = '',
		textboxElement: textboxElement = $bindable(undefined),
		disabled = false,
		value = $bindable(''),
		height = undefined,
		showError = false,
		errorText = '',
		tooltipLocation = 'top',
		tooltipContent = undefined,
		tooltipText = undefined,
		onblur = undefined,
		onfocus = undefined,
		onchange = undefined,
		oninput = undefined,
		onkeydown = undefined,
		onkeypress = undefined,
		onkeyup = undefined,
		...rest
	}: TextAreaProps = $props();

	let resolvedName = $derived((name || label || autoName).replace(/[^a-zA-Z0-9_\-:.]/g, '_'));

	let showRequiredRing = $state(false);

	const uid = $props.id();
	/** `inputId`, else an `id` passed through to the textarea, else a generated, SSR-stable id. */
	const id = $derived(inputId || (rest.id as string | undefined) || uid);
	/** Id of FormGroup's error text (FormGroup convention: `{id}-error`). */
	let errorId = $derived(`${id}-error`);
	let errorShown = $derived(showError && !!errorText);

	let style = $derived(
		[rest.style, height ? `height: ${height}` : ''].filter(Boolean).join('; ') || undefined
	);

	function addToken(el: Element, attr: string, token: string) {
		const tokens = (el.getAttribute(attr) ?? '').split(/\s+/).filter(Boolean);
		if (!tokens.includes(token)) el.setAttribute(attr, [...tokens, token].join(' '));
	}

	function removeToken(el: Element, attr: string, token: string) {
		const tokens = (el.getAttribute(attr) ?? '').split(/\s+/).filter((t) => t && t !== token);
		if (tokens.length) el.setAttribute(attr, tokens.join(' '));
		else el.removeAttribute(attr);
	}

	// Link the error text while it shows. Added as a token rather than rendered as an attribute,
	// so it merges with the consumer's aria-describedby (passed through `rest`) and with tokens
	// that a wrapping Tooltip adds at runtime, instead of overwriting them.
	$effect(() => {
		const el = textboxElement;
		const token = errorId;
		// Re-apply after Svelte rewrites the attribute because the consumer's value changed
		void rest['aria-describedby'];
		if (!el || !errorShown) return;
		addToken(el, 'aria-describedby', token);
		return () => removeToken(el, 'aria-describedby', token);
	});
</script>

<div class="textarea-container {containerClass}">
	<FormGroup
		{label}
		{required}
		{id}
		class={groupClass}
		{showError}
		{errorText}
		{tooltipLocation}
		{tooltipContent}
		{tooltipText}
	>
		<!-- svelte-ignore a11y_autofocus -->
		<textarea
			{...rest}
			class="{showRequiredRing ? '!border-required' : ''} {showError ? 'show-error' : ''} {classes}"
			{id}
			name={resolvedName}
			{placeholder}
			{disabled}
			{autofocus}
			{required}
			aria-invalid={showError ? 'true' : rest['aria-invalid']}
			autocomplete={autocomplete as any}
			{style}
			bind:value
			bind:this={textboxElement}
			onblur={(e) => onblur?.(value, e)}
			onfocus={(e) => onfocus?.(value, e)}
			{onchange}
			{oninput}
			{onkeydown}
			{onkeypress}
			{onkeyup}></textarea>
	</FormGroup>
</div>

<style>
	textarea {
		display: block;
		width: 100%;
		min-height: calc(2.25rem + 2px);
		padding: 0.5rem;
		font-size: 1rem;
		font-weight: 400;
		line-height: 1.5;
		color: var(--text-base);
		background-color: var(--input-bg-color);
		background-image: none;
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		appearance: none;
		transition:
			border-color 0.15s ease-in-out,
			box-shadow 0.15s ease-in-out;
		resize: vertical;

		&::placeholder {
			color: #6c757d;
			opacity: 1;
		}

		&:focus {
			border-color: var(--ui-primary);
			outline: 0;
			box-shadow: none;
		}

		&:disabled {
			background-color: var(--border-color);
			opacity: 0.5;
			cursor: not-allowed;
		}
	}

	:global(.dark) textarea {
		/* Native dark resize grip (and scrollbar) that follows the corner radius */
		color-scheme: dark;
		background-color: var(--input-bg-color);
		color: var(--text-base);
		border-color: var(--border-color);

		&::placeholder {
			color: #9ca3af;
		}

		&:focus {
			border-color: var(--ui-accent);
		}

		&:disabled {
			background-color: var(--border-color);
			opacity: 0.5;
		}
	}

	/* After the dark rule so the error border wins in both themes */
	textarea.show-error {
		border-color: var(--danger-text);
	}

	.loader {
		position: absolute;
		right: 0.5rem;
		top: 0.5rem;
	}
</style>
