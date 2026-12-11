<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface FormGroupProps {
		/** Label text displayed above the form field */
		label: string;
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/**
		 * ID of the labelled form control. Generated when omitted. The label element gets
		 * `{id}-label` and the error text `{id}-error`, so a control can reference them with
		 * `aria-labelledby` / `aria-describedby`.
		 */
		id?: string;
		/**
		 * Render the label as a `<label for={id}>` (default). Set to `false` for composite
		 * widgets (radio groups, chip lists, ...) that are not a single labelable control: the
		 * label is then a plain element with the same look and id, for the widget to reference
		 * with `aria-labelledby="{id}-label"`.
		 */
		labelFor?: boolean;
		/** Additional CSS classes */
		class?: string;
		/** Show error state styling */
		showError?: boolean;
		/** Error message to display (rendered with id `{id}-error` while `showError` is set) */
		errorText?: string;
		/** Rich tooltip content using a Svelte snippet */
		tooltipContent?: Snippet;
		/** Simple tooltip text */
		tooltipText?: string;
		/** Position of the tooltip */
		tooltipLocation?: 'top' | 'bottom' | 'left' | 'right';
		/** Form field content */
		children: Snippet;
	}
</script>

<script lang="ts">
	import { Icon, iconInfoCircle } from '#lib/icon/index.js';
	import Tooltip from '#lib/ui/Tooltip.svelte';

	let {
		label,
		required = false,
		id = undefined,
		labelFor = true,
		class: classes = '',
		showError = false,
		errorText = '',
		tooltipContent,
		tooltipText,
		tooltipLocation = 'top',
		children
	}: FormGroupProps = $props();

	const uid = $props.id();
	const computedId = $derived(id || uid);
</script>

<div class="form-group {classes}">
	{#if label}
		<div class="label-row">
			{#if labelFor}
				<label class="label" id="{computedId}-label" for={computedId}>
					{label}
					{#if required}
						<!-- The control itself carries required; the asterisk is visual only -->
						<span class="text-required" aria-hidden="true">*</span>
					{/if}
				</label>
			{:else}
				<span class="label" id="{computedId}-label">
					{label}
					{#if required}
						<span class="text-required" aria-hidden="true">*</span>
					{/if}
				</span>
			{/if}
			{#if tooltipContent || tooltipText}
				<!-- Outside the label: a button inside a <label> is invalid, and it must be focusable
				     so keyboard and screen reader users can reach the tooltip -->
				<Tooltip {tooltipContent} location={tooltipLocation} text={tooltipText}>
					<button type="button" class="info-button" aria-label="More information">
						<Icon svg={iconInfoCircle} size="1em" stroke="var(--accent-color)" />
					</button>
				</Tooltip>
			{/if}
		</div>
	{/if}

	{@render children?.()}

	{#if showError && errorText}
		<div class="error-text" id="{computedId}-error">{errorText}</div>
	{/if}
</div>

<style>
	.label-row {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		font-size: 0.875rem;
		line-height: 1.25rem;
		margin-bottom: 0.25rem;
	}

	.label {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		font-size: 0.875rem;
		line-height: 1.25rem;
		font-weight: 500;
		color: var(--label-color, var(--bs-secondary, #6c757d));
	}

	/* Without a tooltip button the label spans the row, so the whole row stays clickable */
	.label:last-child {
		flex-grow: 1;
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
	}

	.info-button:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: 2px;
	}

	.text-required {
		color: var(--danger-text);
	}

	.error-text {
		color: var(--danger-text);
		font-size: 0.875rem;
		margin-top: 0.25rem;
	}
</style>
