<script lang="ts">
	import { type Snippet } from 'svelte';
	import FormGroup from '#lib/form/FormGroup.svelte';
	import Loader from '#lib/ui/Loader.svelte';
	import Icon from '#lib/icon/Icon.svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';

	const autoName = `number-${crypto.randomUUID()}`;

	/** When Number keeps the value within `min`/`max` */
	export type NumberClamp = 'blur' | 'never';

	/** Props specific to Number (the rest of `NumberProps` is passed through to the `<input>`) */
	export interface NumberOwnProps {
		/** HTML name attribute for the input (falls back to label, then auto-generated) */
		name?: string;
		/** Label text displayed above the input */
		label?: string;
		/** Custom ID for the input element */
		inputId?: string;
		/** Placeholder text when input is empty */
		placeholder?: string;
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/** Auto-focus the input on mount */
		autofocus?: boolean;
		/** HTML autocomplete attribute for the input */
		autocomplete?: string;
		/** Show loading spinner inside the input */
		loading?: boolean;
		/** CSS classes for the FormGroup wrapper */
		groupClass?: string;
		/** Reference to the input DOM element */
		numberElement?: HTMLElement;
		/** SVG icon displayed on the left side */
		leftIconSvg?: string;
		/** CSS classes for the input element */
		class?: string;
		/** CSS classes for the container element */
		containerClass?: string;
		/** Disable the input */
		disabled?: boolean;
		/** Show the value without allowing edits; unlike `disabled` it stays focusable and selectable */
		readonly?: boolean;
		/** Input value (bindable) */
		value?: number;
		/** Whether the input is currently focused */
		isFocused?: boolean;
		/** Show error state styling */
		showError?: boolean;
		/** Error message to display */
		errorText?: string;
		/** Position of the tooltip */
		tooltipLocation?: 'top' | 'bottom' | 'left' | 'right';
		/** Rich tooltip content using a Svelte snippet */
		tooltipContent?: Snippet;
		/** Tooltip text on hover */
		tooltipText?: string;
		/** Minimum allowed value */
		min?: number;
		/** Maximum allowed value */
		max?: number;
		/** Increment/decrement step value */
		step?: number;
		/**
		 * Display format used while the field is not being edited, e.g.
		 * `{ style: 'currency', currency: 'AUD', maximumFractionDigits: 0 }` shows `$14,580`.
		 * Setting it renders a text input (`inputmode="decimal"`): on focus the raw, unrounded number
		 * is shown for editing, `value` holds the parsed, unrounded number while typing, and the
		 * field is reformatted on blur. ArrowUp/ArrowDown step by `step` (default 1).
		 * Without it, a native number input is rendered.
		 */
		format?: Intl.NumberFormatOptions | ((value: number) => string);
		/** Locale for `format` and the default `parse` (defaults to the browser locale) */
		locale?: string;
		/**
		 * Turns typed text into a number (with `format`). Return `undefined` for empty or invalid text.
		 * The default strips the locale's grouping separators, currency symbols and other text.
		 */
		parse?: (text: string) => number | undefined;
		/**
		 * `'blur'` (default) moves a value outside `min`/`max` to the nearest limit when the change is
		 * committed (blur, Enter). `'never'` keeps the typed value and shows the error state instead.
		 */
		clamp?: NumberClamp;
		/** Callback when Enter key is pressed */
		onenter?: (value: number) => void;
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
		/** Callback when input gains focus */
		onfocus?: (value: number | undefined, e: FocusEvent) => void;
		/** Callback when input loses focus */
		onblur?: (value: number | undefined, e: FocusEvent) => void;
		/** Content to render on the right side of the input */
		right?: Snippet;
		/** Additional content below the input */
		children?: Snippet;
	}

	/**
	 * Number props. Any other attribute (`aria-*`, `data-*`, `inputmode`, ...) is passed through to
	 * the `<input>`.
	 */
	export interface NumberProps
		extends
			NumberOwnProps,
			Omit<HTMLInputAttributes, keyof NumberOwnProps | 'type' | `bind:${string}`> {}

	let {
		name,
		label = '',
		inputId = undefined,
		placeholder = undefined,
		required = false,
		autofocus = false,
		autocomplete = undefined,
		loading = false,
		class: classes = '',
		containerClass = '',
		groupClass = '',
		numberElement: numberElement = $bindable(undefined),
		leftIconSvg = undefined,
		disabled = false,
		readonly = false,
		value = $bindable(undefined),
		isFocused = false,
		showError = false,
		errorText = '',
		tooltipLocation = 'top',
		tooltipContent = undefined,
		tooltipText = undefined,
		min = undefined,
		max = undefined,
		step = undefined,
		format = undefined,
		locale = undefined,
		parse = undefined,
		clamp = 'blur',
		onenter = undefined,
		onchange = undefined,
		oninput = undefined,
		onkeydown = undefined,
		onkeypress = undefined,
		onkeyup = undefined,
		onfocus = undefined,
		onblur = undefined,
		right,
		children,
		...rest
	}: NumberProps = $props();

	let resolvedName = $derived((name || label || autoName).replace(/[^a-zA-Z0-9_\-:.]/g, '_'));

	const uid = $props.id();
	/** `inputId`, else an `id` passed through to the input, else a generated, SSR-stable id. */
	let id = $derived(inputId || (rest.id as string | undefined) || uid);
	/** Id of the error text (shared convention with FormGroup: `{id}-error`). */
	let errorId = $derived(`${id}-error`);

	/** True when `value` is outside `min`/`max` (only possible to keep with `clamp="never"`) */
	let outOfRange = $derived(
		value !== undefined &&
			((min !== undefined && value < min) || (max !== undefined && value > max))
	);

	let rangeError = $derived.by(() => {
		if (!outOfRange) return '';
		if (min !== undefined && max !== undefined) return `Enter a value from ${min} to ${max}`;
		if (min !== undefined) return `Enter a value of at least ${min}`;
		return `Enter a value of at most ${max}`;
	});

	let hasError = $derived(showError || (clamp === 'never' && outOfRange));
	let visibleError = $derived(showError ? errorText : clamp === 'never' ? rangeError : '');
	let errorShown = $derived(hasError && !!visibleError);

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
		const el = numberElement;
		const token = errorId;
		// Re-apply after Svelte rewrites the attribute because the consumer's value changed
		void rest['aria-describedby'];
		if (!el || !errorShown) return;
		addToken(el, 'aria-describedby', token);
		return () => removeToken(el, 'aria-describedby', token);
	});

	const extraClasses: string[] = $derived.by(() => {
		const classes = [];
		if (right) classes.push('rounded-r-none');
		if (leftIconSvg) classes.push('with-left-icon');
		if (disabled) classes.push('disabled');
		if (readonly) classes.push('readonly');
		if (hasError) classes.push('show-error');

		return classes;
	});

	function clampValue(numValue: number): number {
		if (clamp === 'never') return numValue;
		if (min !== undefined && numValue < min) numValue = min;
		if (max !== undefined && numValue > max) numValue = max;
		return numValue;
	}

	function handleChange(e: Event) {
		const input = e.target as HTMLInputElement;
		const numValue = parseFloat(input.value);

		// Validate and correct the value
		value = isNaN(numValue) ? undefined : clampValue(numValue);

		// Call user's onchange callback
		onchange?.(e);
	}

	// ---- Formatted mode (`format` set): a text input showing the formatted value when idle ----

	let formatted = $derived(format !== undefined);

	/** Whether the formatted field is being edited (shows the raw text instead of the formatted value) */
	let editing = $state(false);
	/** The text typed while editing */
	let editText = $state('');

	let displayFormatter = $derived.by((): ((value: number) => string) => {
		if (typeof format === 'function') return format;
		const nf = new Intl.NumberFormat(locale, format);
		return (n) => nf.format(n);
	});

	/** Separators of the locale, used for the raw editing text and the default parse */
	let separators = $derived.by(() => {
		const parts = new Intl.NumberFormat(locale).formatToParts(-1234567.5);
		return {
			group: parts.find((p) => p.type === 'group')?.value ?? ',',
			decimal: parts.find((p) => p.type === 'decimal')?.value ?? '.'
		};
	});

	let isPercent = $derived(typeof format === 'object' && format.style === 'percent');

	/** The unrounded value, without grouping, using the locale's decimal separator */
	function rawText(n: number | undefined): string {
		if (n === undefined || isNaN(n)) return '';
		return String(n).replace('.', separators.decimal);
	}

	function defaultParse(text: string): number | undefined {
		const { group, decimal } = separators;
		let t = text.trim();
		if (!t) return undefined;
		const negative = /^\(.*\)$/.test(t) || /[-\u2212]/.test(t);
		const percent = isPercent && t.includes('%');
		// Grouping separators (incl. the (narrow) no-break spaces some locales use), then any
		// currency symbols, letters or signs; the locale decimal becomes '.'.
		t = t
			.split(group)
			.join('')
			.replace(/[\s\u00a0\u202f]/g, '');
		if (decimal !== '.') t = t.split('.').join('').split(decimal).join('.');
		t = t.replace(/[^0-9.]/g, '');
		if (!t || t === '.') return undefined;
		let n = parseFloat(t);
		if (isNaN(n)) return undefined;
		if (negative) n = -n;
		if (percent) n = n / 100;
		return n;
	}

	function parseText(text: string): number | undefined {
		const n = parse ? parse(text) : defaultParse(text);
		return n === undefined || isNaN(n) ? undefined : n;
	}

	let displayText = $derived(
		editing ? editText : value === undefined || isNaN(value) ? '' : displayFormatter(value)
	);

	function handleFormattedFocus(e: FocusEvent) {
		editText = rawText(value);
		editing = true;
		isFocused = true;
		onfocus?.(value, e);
	}

	function handleFormattedInput(e: Event) {
		editText = (e.target as HTMLInputElement).value;
		value = parseText(editText);
		oninput?.(e);
	}

	/** Applies `clamp` to the typed value (on Enter and on the change event fired at blur) */
	function clampTyped() {
		if (value === undefined) return;
		const clamped = clampValue(value);
		if (clamped !== value) {
			value = clamped;
			editText = rawText(clamped);
		}
	}

	function commitFormatted(e: Event) {
		clampTyped();
		onchange?.(e);
	}

	function handleFormattedBlur(e: FocusEvent) {
		editing = false;
		isFocused = false;
		onblur?.(value, e);
	}

	function stepBy(direction: 1 | -1) {
		const size = step ?? 1;
		const base = value ?? 0;
		// Round away floating-point noise from the addition (0.1 + 0.2), not the user's own digits.
		const decimals = Math.max(decimalPlaces(base), decimalPlaces(size));
		const next = clampValue(parseFloat((base + direction * size).toFixed(decimals)));
		value = next;
		editText = rawText(next);
	}

	function decimalPlaces(n: number): number {
		const text = String(n);
		if (text.includes('e-')) return Math.min(20, parseInt(text.split('e-')[1], 10));
		return text.split('.')[1]?.length ?? 0;
	}

	function handleFormattedKeyDown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			clampTyped();
			if (value !== undefined) onenter?.(value);
		} else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !readonly && !disabled) {
			e.preventDefault();
			stepBy(e.key === 'ArrowUp' ? 1 : -1);
		}
		onkeydown?.(e);
	}
</script>

<div class="number-container {containerClass}">
	<FormGroup
		{label}
		{required}
		{id}
		class={groupClass}
		{tooltipLocation}
		{tooltipContent}
		{tooltipText}
	>
		<div class="number-input">
			{#if formatted}
				<!-- svelte-ignore a11y_autofocus -->
				<!-- A text input that steps with ArrowUp/ArrowDown: exposed as a spinbutton so its
				     value and range are announced (a native number input does this itself) -->
				<input
					inputmode="decimal"
					role="spinbutton"
					aria-valuenow={value !== undefined && isFinite(value) ? value : undefined}
					aria-valuemin={min}
					aria-valuemax={max}
					aria-valuetext={displayText || undefined}
					{...rest}
					class="number {classes} {extraClasses.join(' ')}"
					type="text"
					{id}
					name={resolvedName}
					{placeholder}
					{disabled}
					{readonly}
					{autofocus}
					{required}
					aria-invalid={hasError || rest['aria-invalid'] || undefined}
					autocomplete={(autocomplete ?? 'off') as any}
					value={displayText}
					bind:this={numberElement}
					onfocus={handleFormattedFocus}
					onblur={handleFormattedBlur}
					oninput={handleFormattedInput}
					onchange={commitFormatted}
					onkeydown={handleFormattedKeyDown}
					{onkeypress}
					{onkeyup}
				/>
			{:else}
				<!-- svelte-ignore a11y_autofocus -->
				<input
					{...rest}
					class="number {classes} {extraClasses.join(' ')}"
					type="number"
					{id}
					name={resolvedName}
					{placeholder}
					{disabled}
					{readonly}
					{autofocus}
					{required}
					{min}
					{max}
					{step}
					aria-invalid={hasError || rest['aria-invalid'] || undefined}
					autocomplete={autocomplete as any}
					bind:value
					bind:this={numberElement}
					onblur={(e) => {
						isFocused = false;
						onblur?.(value, e);
					}}
					onfocus={(e) => {
						isFocused = true;
						onfocus?.(value, e);
					}}
					onchange={handleChange}
					{oninput}
					onkeydown={(e) => {
						if (e.key === 'Enter' && value !== undefined) {
							onenter?.(value);
						}
						onkeydown?.(e);
					}}
					{onkeypress}
					{onkeyup}
				/>
			{/if}
			{#if leftIconSvg && !loading}
				<div class="left-icon">
					<Icon svg={leftIconSvg} size="1.125em" />
				</div>
			{/if}
			{#if loading}
				<div
					class="absolute
				top-1/2 -translate-y-1/2
				-translate-x-1/2
				{leftIconSvg ? 'left-4' : 'right-0'}"
				>
					<Loader inline sizeOverride="1.1rem" />
				</div>
			{:else}
				<div class="contents">
					{@render right?.()}
				</div>
			{/if}
		</div>
		{#if hasError && visibleError}
			<div class="text-error text-sm" id={errorId}>{visibleError}</div>
		{/if}
		{@render children?.()}
	</FormGroup>
</div>

<style>
	.number-input {
		position: relative;
		display: flex;
	}

	.number {
		width: 100%;
		font-size: 1rem;
		line-height: 1.5rem;
		padding: 0.25rem;
		border: 1px solid var(--border-color);
		background-color: var(--input-bg-color);
		color: var(--text-color);
		border-radius: var(--ui-radius);
		padding: 0.25rem 0.5rem;
		box-sizing: border-box;
	}

	.number.disabled {
		opacity: 0.5;
		cursor: not-allowed;
		background: var(--border-color);
	}

	.number.readonly {
		background-color: var(--page-bg);
		border-style: dashed;
		cursor: default;
	}

	.number:focus {
		border-color: var(--accent-color);
		outline: 2px solid transparent;
		outline-offset: 2px;

		& ~ .left-icon {
			color: var(--accent-color);
		}
	}

	.rounded-r-none {
		border-top-right-radius: 0;
		border-bottom-right-radius: 0;
	}

	.with-left-icon {
		padding-left: 2rem;
	}

	.left-icon {
		position: absolute;
		pointer-events: none;
		top: 50%;
		transform: translateY(-40%);
		left: 0.5rem;
		color: rgb(115 115 115);
	}

	.show-error {
		border-color: var(--danger-text);
	}

	.text-error {
		color: var(--danger-text);
	}
</style>
