<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface CheckboxProps {
		/** HTML name attribute for the checkbox (falls back to label, then auto-generated) */
		name?: string;
		/** Label text displayed next to the checkbox */
		label?: string;
		/** Mark field as required (sets `required` on the input and shows an asterisk) */
		required?: boolean;
		/** Additional CSS classes */
		class?: string;
		/** Custom ID for the input element (generated when omitted). The error text gets `{id}-error`. */
		inputId?: string;
		/** Disable the checkbox */
		disabled?: boolean;
		/** Show error state styling (also sets `aria-invalid` on the input) */
		showError?: boolean;
		/** Error message to display */
		errorText?: string;
		/** Whether the checkbox is checked (bindable) */
		checked?: boolean;
		/** When true, the checkbox state is controlled externally only. Clicking will call onchange but won't toggle the checkbox. */
		controlled?: boolean;
		/** Whether the checkbox is in an indeterminate state */
		indeterminate?: boolean;
		/** Callback when checked state changes */
		onchange?: (e: boolean) => void;
		/** Accessible label for screen readers (use when no visible label) */
		ariaLabel?: string;
		/** Simple tooltip text, shown from an info button after the label */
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
		name,
		label,
		required = false,
		class: classes = '',
		inputId = undefined,
		disabled = false,
		showError = false,
		errorText = '',
		checked = $bindable(false),
		controlled = false,
		indeterminate = false,
		onchange = undefined,
		ariaLabel = undefined,
		tooltipText = undefined,
		tooltipLocation = 'top',
		tooltipContent = undefined
	}: CheckboxProps = $props();

	const autoName = `checkbox-${crypto.randomUUID()}`;
	const uid = $props.id();

	let resolvedName = $derived((name || label || autoName).replace(/[^a-zA-Z0-9_\-:.]/g, '_'));

	/** `inputId`, else a generated, SSR-stable id. Never derived from the label, which can repeat. */
	const id = $derived(inputId || uid);
	const errorId = $derived(`${id}-error`);
	const errorShown = $derived(showError && !!errorText);
	/**
	 * `showError` drives the invalid state. A required box that is still unchecked would otherwise
	 * be announced as invalid by Chrome from page load, before the user has done anything.
	 */
	const invalidState = $derived(showError ? 'true' : required ? 'false' : undefined);

	let inputEl = $state<HTMLInputElement>();
	$effect(() => {
		if (inputEl) inputEl.indeterminate = indeterminate;
	});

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
	// so it merges with tokens a wrapping Tooltip adds at runtime instead of overwriting them.
	$effect(() => {
		const el = inputEl;
		const token = errorId;
		if (!el || !errorShown) return;
		addToken(el, 'aria-describedby', token);
		return () => removeToken(el, 'aria-describedby', token);
	});
</script>

<div class="checkbox-container {disabled ? 'disabled' : ''}">
	<div class="checkbox-row">
		<label for={id}>
			{#if controlled}
				<input
					bind:this={inputEl}
					class="checkbox text-base accent-accent mr-1 {showError ? 'error' : ''} {classes}"
					type="checkbox"
					{id}
					name={resolvedName}
					{disabled}
					{required}
					{checked}
					aria-label={ariaLabel}
					aria-invalid={invalidState}
					onchange={(e) => {
						e.currentTarget.checked = checked;
						onchange?.(!checked);
					}}
				/>
			{:else}
				<input
					bind:this={inputEl}
					class="checkbox text-base accent-accent mr-1 {showError ? 'error' : ''} {classes}"
					type="checkbox"
					{id}
					name={resolvedName}
					{disabled}
					{required}
					bind:checked
					aria-label={ariaLabel}
					aria-invalid={invalidState}
					onchange={() => onchange?.(checked)}
				/>
			{/if}
			<span class="label-text">
				{label}
				{#if required}
					<!-- The input carries required; the asterisk is visual only -->
					<span class="required" aria-hidden="true">*</span>
				{/if}
			</span>
		</label>
		{#if tooltipContent || tooltipText}
			<!-- Outside the label: a button inside a <label> is invalid, and it must be focusable so
			     keyboard and screen reader users can reach the tooltip -->
			<Tooltip {tooltipContent} location={tooltipLocation} text={tooltipText}>
				<button type="button" class="info-button" aria-label="More information">
					<Icon svg={iconInfoCircle} size="1em" stroke="var(--accent-color)" />
				</button>
			</Tooltip>
		{/if}
	</div>
	{#if errorShown}
		<div class="error-text" id={errorId}>{errorText}</div>
	{/if}
</div>

<style>
	.checkbox-row {
		display: flex;
		flex-direction: row;
		align-items: center;
		gap: 0.25rem;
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
		cursor: pointer;
		border-radius: var(--ui-radius-sm);
	}

	.info-button:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: 2px;
	}

	label {
		display: flex;
		flex-direction: row;
		align-items: center;
		user-select: none;
		cursor: pointer;
	}

	/* Without a tooltip button the label spans the row, so the whole row stays clickable */
	label:last-child {
		flex-grow: 1;
	}

	.disabled label,
	.disabled input {
		cursor: not-allowed;
	}

	input {
		position: relative !important;
		flex-shrink: 0;
		-webkit-appearance: none;
		-moz-appearance: none;
		appearance: none;
		margin: 0.5rem;
		box-sizing: content-box;
		overflow: hidden;
		cursor: pointer;
	}

	input:before {
		content: '';
		display: block;
		box-sizing: content-box;
		width: 1rem;
		height: 1rem;
		border: 2px solid #ccc;
		transition: 0.2s border-color ease;
	}
	:global(.dark) input:before {
		border-color: #666;
	}
	input:checked:before {
		border-color: var(--ui-primary);
		transition: 0.5s border-color ease;
	}
	:global(.dark) input:checked:before {
		border-color: var(--ui-accent);
	}

	input:disabled:before {
		border-color: #ccc;
		background-color: #ccc;
		opacity: 0.5;
	}
	:global(.dark) input:disabled:before {
		border-color: #666;
		background-color: #666;
	}
	input:after {
		content: '';
		display: block;
		position: absolute;
		box-sizing: content-box;
		top: 50%;
		left: 50%;
		transform-origin: 50% 50%;
		background-color: var(--ui-primary);
		width: 1rem;
		height: 1rem;
		border-radius: 100vh;
		transform: translate(-50%, -50%) scale(0);
	}
	input:disabled:after {
		opacity: 0.5;
	}
	:global(.dark) input:after {
		background-color: var(--ui-accent);
	}

	input[type='checkbox']:before {
		border-radius: 0.25rem;
	}
	input[type='checkbox']:after {
		width: 0.4375rem;
		height: 0.875rem;
		border-radius: 0;
		transform: translate(-50%, -85%) scale(0) rotate(45deg);
		background-color: transparent;
		box-shadow: 4px 4px 0px 0px var(--ui-primary);
	}
	:global(.dark) input[type='checkbox']:after {
		box-shadow: 4px 4px 0px 0px var(--ui-accent);
	}
	input[type='checkbox']:checked:after {
		-webkit-animation: toggleOnCheckbox 0.2s ease forwards;
		animation: toggleOnCheckbox 0.2s ease forwards;
	}
	input[type='checkbox']:indeterminate:before {
		border-color: var(--ui-primary);
	}
	:global(.dark) input[type='checkbox']:indeterminate:before {
		border-color: var(--ui-accent);
	}
	input[type='checkbox']:indeterminate:after {
		width: 0.625rem;
		height: 2px;
		border-radius: 1px;
		background-color: var(--ui-primary);
		box-shadow: none;
		transform: translate(-50%, -50%) scale(1);
	}
	:global(.dark) input[type='checkbox']:indeterminate:after {
		background-color: var(--ui-accent);
	}
	input[type='checkbox'].filled:before {
		border-radius: 0.25rem;
		transition:
			0.2s border-color ease,
			0.2s background-color ease;
	}
	input[type='checkbox'].filled:checked:not(:disabled):before {
		background-color: var(--ui-primary);
	}
	:global(.dark) input[type='checkbox'].filled:checked:not(:disabled):before {
		background-color: var(--ui-accent);
	}
	input[type='checkbox'].filled:not(:disabled):after {
		box-shadow: 4px 4px 0px 0px white;
	}
	@-webkit-keyframes toggleOnCheckbox {
		0% {
			opacity: 0;
			transform: translate(-50%, -85%) scale(0) rotate(45deg);
		}
		70% {
			opacity: 1;
			transform: translate(-50%, -85%) scale(0.9) rotate(45deg);
		}
		100% {
			transform: translate(-50%, -85%) scale(0.8) rotate(45deg);
		}
	}
	@keyframes toggleOnCheckbox {
		0% {
			opacity: 0;
			transform: translate(-50%, -85%) scale(0) rotate(45deg);
		}
		70% {
			opacity: 1;
			transform: translate(-50%, -85%) scale(0.9) rotate(45deg);
		}
		100% {
			transform: translate(-50%, -85%) scale(0.8) rotate(45deg);
		}
	}

	input.error:before {
		border-color: var(--danger-text) !important;
	}

	.error-text {
		color: var(--danger-text);
	}
</style>
