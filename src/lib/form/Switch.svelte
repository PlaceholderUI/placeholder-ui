<script module lang="ts">
	import type { Snippet } from 'svelte';

	export type SwitchLabelPosition = 'right' | 'left' | 'top';

	export interface SwitchProps {
		/** Label text displayed next to the switch */
		label?: string;
		/**
		 * Where the label sits relative to the switch.
		 * - `right` (default): switch then label, inline like a checkbox
		 * - `left`: label then switch, with the switch pushed to the far end (settings rows)
		 * - `top`: form-field style label above the switch, matching Textbox/Select
		 */
		labelPosition?: SwitchLabelPosition;
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/** Whether the switch is on (bindable) */
		checked: boolean;
		/** Disable the switch */
		disabled?: boolean;
		/** CSS classes for the container element */
		containerClass?: string;
		/** CSS classes for the switch element */
		switchClass?: string;
		/** Custom ID for the switch element */
		inputId?: string;
		/** Callback when switch state changes */
		onchange?: (value: boolean) => void;
		/** Show error state styling */
		showError?: boolean;
		/** Error message to display */
		errorText?: string;
		/** Accessible label for screen readers (use when no visible label) */
		ariaLabel?: string;
		/** Simple tooltip text */
		tooltipText?: string;
		/** Position of the tooltip */
		tooltipLocation?: 'top' | 'bottom' | 'left' | 'right';
		/** Rich tooltip content using a Svelte snippet */
		tooltipContent?: Snippet;
	}
</script>

<script lang="ts">
	import { Icon, iconInfoCircle } from '#lib/icon/index.js';
	import Tooltip from '#lib/ui/Tooltip.svelte';

	let {
		label,
		labelPosition = 'right',
		required = false,
		checked = $bindable(),
		disabled = false,
		containerClass = '',
		switchClass = '',
		inputId = undefined,
		onchange,
		showError = false,
		errorText = '',
		ariaLabel = undefined,
		tooltipText = undefined,
		tooltipLocation = 'top',
		tooltipContent = undefined
	}: SwitchProps = $props();

	const uid = $props.id();
	const id = $derived(inputId || uid);
	const errorId = $derived(`${id}-error`);
	const hasError = $derived(showError && !!errorText);

	const hasLabelText = $derived(!!label || required);
	const hasTooltip = $derived(!!tooltipContent || !!tooltipText);

	// Without a label or ariaLabel the switch falls back to the generic name "Toggle switch".
	// import.meta.env.DEV (Vite) rather than $app/environment, which SvelteKit 3 renamed
	let warned = false;
	$effect(() => {
		if (!import.meta.env.DEV || warned || label || ariaLabel) return;
		warned = true;
		console.warn(
			'Switch: no `label` or `ariaLabel`, so screen readers announce a generic "Toggle switch". Pass one of them.'
		);
	});

	function handleClick() {
		if (disabled) return;
		checked = !checked;
		onchange?.(checked);
	}
</script>

{#snippet control()}
	<button
		{id}
		role="switch"
		type="button"
		aria-checked={checked}
		aria-label={label ? undefined : (ariaLabel ?? 'Toggle switch')}
		aria-required={required || undefined}
		aria-invalid={showError || undefined}
		aria-describedby={hasError ? errorId : undefined}
		onclick={handleClick}
		class={[`switch ${switchClass}`, { error: showError }]}
		{disabled}
	>
		<span class="thumb"></span>
	</button>
{/snippet}

<!-- DOM order follows the visual order, so Tab reaches the switch and the info button in the
     order they appear. Grid areas place the items; the label uses display: contents so its
     text and filler (the whole gap up to the switch) stay clickable. -->
<div class={[`switch-container ${labelPosition} ${containerClass}`, { disabled }]}>
	<div class="switch-row">
		{#if labelPosition === 'right'}
			{@render control()}
		{/if}
		{#if hasLabelText}
			<label for={id}>
				<span class="label-text">
					{label}
					{#if required}
						<!-- The switch carries aria-required; the asterisk is visual only -->
						<span class="required" aria-hidden="true">*</span>
					{/if}
				</span>
				<span class="filler" aria-hidden="true"></span>
			</label>
		{/if}
		{#if hasTooltip}
			<!-- Outside the label: a button inside a <label> is invalid, and it must be focusable
			     so keyboard and screen reader users can reach the tooltip -->
			<span class="info">
				<Tooltip {tooltipContent} location={tooltipLocation} text={tooltipText}>
					<button type="button" class="info-button" aria-label="More information">
						<Icon svg={iconInfoCircle} size="1em" stroke="var(--accent-color)" />
					</button>
				</Tooltip>
			</span>
		{/if}
		{#if labelPosition !== 'right'}
			{@render control()}
		{/if}
	</div>
	{#if hasError}
		<div class="error-text" id={errorId}>{errorText}</div>
	{/if}
</div>

<style>
	.switch-container {
		--switch-track-off: #c4c9d0;
		--switch-track-off-hover: #adb3bc;
		--switch-track-on: var(--ui-primary);
		--switch-thumb: #fff;
		--switch-thumb-on: var(--ui-primary-contrast-color);
	}

	:global(.dark) .switch-container {
		--switch-track-off: #4a4d55;
		--switch-track-off-hover: #5c606a;
		--switch-track-on: var(--ui-accent);
		--switch-thumb: #d4d6da;
		--switch-thumb-on: var(--ui-accent-contrast-color);
	}

	/* Grid areas place the items in every position, so the DOM can follow the visual order */
	.switch-row {
		display: inline-grid;
		grid-template-areas: 'switch text info';
		align-items: center;
		justify-content: start;
		user-select: none;
		color: var(--text-color);
		line-height: 1.25;
	}

	/* The label's boxes (text and filler) become grid items but still toggle the switch on click */
	label {
		display: contents;
		cursor: pointer;
	}

	.label-text {
		grid-area: text;
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		/* Padding rather than a grid gap, so the space next to the switch stays clickable */
		padding-inline-start: 0.625em;
	}

	.filler {
		display: none;
	}

	.info {
		grid-area: info;
		display: inline-flex;
		align-items: center;
		margin-inline-start: 0.25em;
	}

	.switch + .info {
		margin-inline-start: 0.625em;
	}

	.info-button {
		display: inline-flex;
		align-items: center;
		padding: 0;
		margin: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		border-radius: var(--ui-radius-sm);
		cursor: pointer;
	}

	.info-button:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: 2px;
	}

	/* Label first, switch pushed to the far end; the filler keeps the gap clickable */
	.left .switch-row {
		display: grid;
		grid-template-areas: 'text info filler switch';
		grid-template-columns: auto auto minmax(0.625em, 1fr) auto;
	}

	.left .label-text {
		padding-inline-start: 0;
	}

	.left .filler {
		display: block;
		grid-area: filler;
		align-self: stretch;
	}

	/* Form-field style: matches FormGroup labels above Textbox, Select, etc. */
	.top .switch-row {
		grid-template-areas:
			'text info'
			'switch switch';
	}

	.top .label-text {
		padding-inline-start: 0;
		padding-bottom: 0.25rem;
		font-size: 0.875rem;
		line-height: 1.25rem;
		font-weight: 500;
		color: var(--label-color, #6c757d);
	}

	.top .info {
		padding-bottom: 0.25rem;
		font-size: 0.875rem;
	}

	.top .switch {
		justify-self: start;
	}

	.switch {
		grid-area: switch;
		flex-shrink: 0;
		box-sizing: border-box;
		position: relative;
		width: 2.25em;
		height: 1.25em;
		margin: 0;
		padding: 0;
		font-size: inherit;
		background-color: var(--switch-track-off);
		border: none;
		border-radius: 999px;
		cursor: pointer;
		transition:
			background-color 0.2s ease,
			box-shadow 0.2s ease;
	}

	.thumb {
		position: absolute;
		top: 0.125em;
		left: 0.125em;
		width: 1em;
		height: 1em;
		border-radius: 50%;
		background-color: var(--switch-thumb);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
		transition:
			transform 0.2s ease,
			background-color 0.2s ease;
	}

	.switch[aria-checked='true'] {
		background-color: var(--switch-track-on);
	}

	.switch[aria-checked='true'] .thumb {
		transform: translateX(1em);
		background-color: var(--switch-thumb-on);
	}

	.switch-row:has(label:hover) .switch:not(:disabled)[aria-checked='false'],
	.switch:not(:disabled)[aria-checked='false']:hover {
		background-color: var(--switch-track-off-hover);
	}

	.switch:focus {
		outline: none;
	}

	.switch:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: 2px;
	}

	.switch.error {
		box-shadow: inset 0 0 0 2px var(--danger-text);
	}

	.disabled {
		opacity: 0.5;
	}

	.disabled label,
	.switch:disabled {
		cursor: not-allowed;
	}

	.required {
		color: var(--danger-text);
	}

	.error-text {
		color: var(--danger-text);
		font-size: 0.875rem;
		margin-top: 0.25rem;
	}

	@media (prefers-reduced-motion: reduce) {
		.switch,
		.thumb {
			transition: none;
		}
	}
</style>
