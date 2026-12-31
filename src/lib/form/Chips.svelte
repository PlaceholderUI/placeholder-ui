<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import type { ComboBoxItem } from '#lib/models/ComboBoxItem.js';
	import type { ButtonVariant } from '#lib/ui/ButtonVariant.js';
	import FormGroup from '#lib/form/FormGroup.svelte';
	import { iconCheck } from '#lib/icon/index.js';
	import Button from '#lib/ui/Button.svelte';
	import { rovingFocus } from '#lib/util/RovingFocus.js';

	export interface ChipsProps {
		/**
		 * Label text displayed above the chips. It names the chip group (`aria-labelledby`); without
		 * it, pass `ariaLabel` so the group still has an accessible name
		 */
		label?: string;
		/** Accessible name for the chip group when there is no visible `label` */
		ariaLabel?: string;
		/** Visual style variant for chips */
		variant?: ButtonVariant;
		/** Visual style variant for selected/checked chips */
		selectedVariant?: ButtonVariant;
		/** Visual style variant for deselected chips (overrides variant for unselected state) */
		deselectedVariant?: ButtonVariant;
		/** Available chip options */
		options: ComboBoxItem[];
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/** Show error state styling */
		showError?: boolean;
		/** Error message to display */
		errorText?: string;
		/** Additional CSS classes */
		class?: string;
		/** CSS classes for the container element */
		containerClass?: string;
		/** Disable all chips */
		disabled?: boolean;
		/** Selected value for single selection mode (bindable) */
		value?: string;
		/** Selected values for multiple selection mode (bindable) */
		values?: string[];
		/**
		 * Allow selecting multiple chips. Multiple mode is a group of toggle buttons
		 * (`aria-pressed`), each its own Tab stop. Single mode is a radio group: one Tab stop, the
		 * arrow keys / Home / End move the selection
		 */
		multiple?: boolean;
		/** Allow deselecting the current selection */
		deselectable?: boolean;
		/** Position of the tooltip */
		tooltipLocation?: 'top' | 'bottom' | 'left' | 'right';
		/** Callback when selection changes */
		onchange?: (e: string | string[] | undefined) => void;
	}

	let {
		label = '',
		ariaLabel = undefined,
		variant = undefined,
		selectedVariant = undefined,
		deselectedVariant = undefined,
		options,
		required = false,
		showError = false,
		errorText = '',
		class: classes = '',
		containerClass = '',
		disabled = false,
		tooltipLocation = 'top',
		value = $bindable(),
		values = $bindable([]),
		multiple = false,
		deselectable = true,
		onchange = undefined
	}: ChipsProps = $props();

	const uid = $props.id();
	const labelId = `${uid}-label`;
	const errorId = `${uid}-error`;
	const hasError = $derived(showError && !!errorText);

	function handleChange(option: ComboBoxItem) {
		if (!multiple) {
			if (option.value === value) {
				if (!deselectable) return;
				value = undefined;
			} else {
				value = option.value;
			}
			onchange?.(value);
		} else {
			if (values.includes(option.value)) {
				if (!deselectable) return;
				values = values.filter((v) => v !== option.value);
			} else {
				values = [...values, option.value];
			}
			onchange?.(values.length > 0 ? values : undefined);
		}
	}
</script>

<div class="radio-container {containerClass}">
	<FormGroup id={uid} labelFor={false} {label} class={classes} {required} {tooltipLocation}>
		<!-- Single mode is a radio group with a roving Tab stop; multiple mode is a group of
		     toggle buttons, each its own Tab stop (the action manages no items then) -->
		<div
			class="
        radio-options
        {required ? 'radio-required' : ''}
		{showError ? 'error' : ''}
        {disabled ? 'disabled' : ''}"
			role={multiple ? 'group' : 'radiogroup'}
			aria-labelledby={label ? labelId : undefined}
			aria-label={label ? undefined : ariaLabel}
			aria-required={!multiple && required ? 'true' : undefined}
			aria-invalid={showError ? 'true' : undefined}
			aria-describedby={hasError ? errorId : undefined}
			{@attach fromAction(rovingFocus, () => ({
				items: multiple ? '' : '[role="radio"]',
				activateOnFocus: true
			}))}
		>
			{#each options as option}
				{const checked = $derived(
					multiple ? values.includes(option.value) : option.value === value
				)}
				{const hasSelection = $derived(multiple ? values.length > 0 : value !== undefined)}
				{const chipVariant = $derived(
					checked
						? (selectedVariant ?? variant)
						: deselectedVariant && (multiple || hasSelection)
							? deselectedVariant
							: variant
				)}
				<div class="flex">
					<!-- One element for both states, so it keeps keyboard focus when toggled -->
					<Button
						class={checked ? 'chip checked' : 'chip'}
						{disabled}
						onclick={() => handleChange(option)}
						svg={checked ? iconCheck : undefined}
						iconSize={'1rem'}
						variant={chipVariant}
						role={multiple ? undefined : 'radio'}
						aria-checked={multiple ? undefined : checked}
						aria-pressed={multiple ? checked : undefined}
					>
						{option.label}
					</Button>
				</div>
			{/each}
		</div>
		{#if hasError}
			<div class="error-text" id={errorId}>{errorText}</div>
		{/if}
	</FormGroup>
</div>

<style>
	.radio-options {
		display: flex;
		gap: 0.5rem;
		border-radius: var(--ui-radius);
	}

	.radio-required {
		padding: 0.25rem;
	}

	.error {
		border: 1px solid var(--danger-text);
	}

	.error-text {
		margin-top: 0.25rem;
		color: var(--danger-text);
	}

	:global(.chip) {
		padding: 0.25rem 1rem !important;
		border-radius: 5rem !important;
	}

	:global(.chip.checked) {
		padding-left: 0.3rem !important;
		padding-right: 0.5rem !important;
	}

	:global(.chip .button) {
		gap: 0.25rem;
	}
</style>
