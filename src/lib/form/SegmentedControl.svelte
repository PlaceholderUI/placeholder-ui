<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import type { ComboBoxItem } from '#lib/models/ComboBoxItem.js';
	import FormGroup from '#lib/form/FormGroup.svelte';
	import { rovingFocus } from '#lib/util/RovingFocus.js';
	import { onMount } from 'svelte';

	export type SegmentedControlSize = 'default' | 'lg';

	export interface SegmentedControlProps {
		/** Available segment options. Options with `disabled` are shown but can't be selected */
		options: ComboBoxItem[];
		/** Currently selected value (bindable) */
		value?: any;
		/** Label text displayed above the control; it also names the radio group */
		label?: string;
		/**
		 * Accessible name for the radio group, for use without a visible `label` (e.g. a
		 * toolbar control). When set it replaces the visible label as the group's name
		 */
		ariaLabel?: string;
		/** Visual size: 'default' (sized to match Textbox/Select) or 'lg' */
		size?: SegmentedControlSize;
		/** Callback when selection changes */
		onchange?: (value: string) => void;
	}

	let {
		options,
		value = $bindable(),
		label,
		ariaLabel,
		size = 'default',
		onchange
	}: SegmentedControlProps = $props();

	const uid = $props.id();

	let containerRef = $state<HTMLDivElement>();
	let buttonElements = $state<HTMLButtonElement[]>([]);
	let backgroundStyle = $state('');

	// Calculate selected index for background positioning using derived state
	const selectedIndex = $derived(options.findIndex((option) => option.value === value));

	// Pending timers, cleared on destroy so they never read state after the component is gone
	const pendingTimers = new Set<ReturnType<typeof setTimeout>>();

	function scheduleRecalculate(delay: number) {
		const id = setTimeout(() => {
			pendingTimers.delete(id);
			recalculateBackground();
		}, delay);
		pendingTimers.add(id);
	}

	onMount(() => {
		return () => {
			for (const id of pendingTimers) clearTimeout(id);
			pendingTimers.clear();
		};
	});

	// Re-measure whenever the control or a segment changes size. This also covers
	// mounting while hidden (e.g. inside a closed Dialog): the observer fires once
	// the control is laid out, and again for late font loads or label changes
	$effect(() => {
		if (!containerRef) return;
		const observer = new ResizeObserver(() => recalculateBackground());
		observer.observe(containerRef);
		for (const button of buttonElements) {
			if (button) observer.observe(button);
		}
		return () => observer.disconnect();
	});

	// Update background position and size based on selected element
	$effect(() => {
		if (selectedIndex >= 0 && buttonElements[selectedIndex] && containerRef) {
			recalculateBackground();
		}
	});

	// Initialize value if undefined using effect (the first enabled option, if there is one)
	$effect(() => {
		if (value === undefined && options && options.length > 0) {
			value = (options.find((option) => !option.disabled) ?? options[0]).value;
		}
	});

	/**
	 * Recalculate the selected item background position/size (e.g. after a layout change).
	 * @param delay Optional delay in milliseconds before measuring (e.g. to let a transition finish)
	 */
	export function recalculateBackground(delay?: number) {
		if (delay) {
			scheduleRecalculate(delay);
			return;
		}

		const selectedButton = buttonElements[selectedIndex];
		if (!selectedButton || !containerRef) return;

		const containerRect = containerRef.getBoundingClientRect();
		const buttonRect = selectedButton.getBoundingClientRect();

		// Not rendered (display: none, e.g. a closed Dialog). Keep the last good
		// position so reopening doesn't animate the background in from zero size
		if (buttonRect.width === 0 && buttonRect.height === 0) return;

		// Absolute positioning is relative to the padding box, but getBoundingClientRect
		// measures from the border's outer edge — subtract the border (clientLeft/clientTop)
		const offsetLeft = buttonRect.left - containerRect.left - containerRef.clientLeft;
		const offsetTop = buttonRect.top - containerRect.top - containerRef.clientTop;
		const width = buttonRect.width;
		const height = buttonRect.height;

		backgroundStyle = `left: ${offsetLeft}px; width: ${width}px; height: ${height}px; top: ${offsetTop}px;`;
	}

	function setValue(newValue: any) {
		if (options.find((option) => option.value === newValue)?.disabled) return;
		value = newValue;
		onchange?.(value);
	}
</script>

{#snippet control()}
	<!-- Radio group semantics: one Tab stop, arrow keys / Home / End move and select
	     (rovingFocus owns the items' tabindex) -->
	<div
		class="segmented-control {size === 'lg' ? 'large' : ''}"
		bind:this={containerRef}
		role="radiogroup"
		aria-label={ariaLabel || undefined}
		aria-labelledby={!ariaLabel && label ? `${uid}-label` : undefined}
		{@attach fromAction(rovingFocus, () => ({ items: '[role="radio"]', activateOnFocus: true }))}
	>
		<div class="segmented-control-background" style={backgroundStyle}></div>
		{#each options as option, index}
			{const isSelected = $derived(option.value === value)}

			<button
				type="button"
				role="radio"
				aria-checked={isSelected}
				disabled={option.disabled}
				bind:this={buttonElements[index]}
				class="segmented-control-item {isSelected ? 'selected' : ''}"
				onclick={() => setValue(option.value)}
			>
				{option.label}
			</button>
		{/each}
	</div>
{/snippet}

{#if label}
	<FormGroup {label} id={uid} labelFor={false}>
		<div class="segmented-control-container">
			{@render control()}
		</div>
	</FormGroup>
{:else}
	{@render control()}
{/if}

<style>
	.segmented-control {
		position: relative;
		display: inline-flex;
		background-color: var(--control-track-bg);
		border-radius: var(--ui-radius-lg);
		border: 1px solid var(--border-color);
		padding: 0.125rem;
		user-select: none;
	}

	.segmented-control-background {
		position: absolute;
		background-color: white;
		border-radius: var(--ui-radius);
		transition: all 0.2s ease-in-out;
		box-shadow:
			0 1px 3px 0 rgba(0, 0, 0, 0.1),
			0 1px 2px 0 rgba(0, 0, 0, 0.06);
	}

	.segmented-control-item {
		position: relative;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		user-select: none;
		border: none;
		background: transparent;
		border-radius: var(--ui-radius);
		padding: 0.125rem 0.75rem;
		font-size: 0.875rem;
		line-height: 1.5rem;
		font-weight: 500;
		color: #6b7280;
		transition: color 0.2s ease-in-out;
		z-index: 1;
	}

	.segmented-control-item:hover {
		color: #374151;
	}

	.segmented-control-item.selected {
		color: #111827;
	}

	.segmented-control-item:disabled {
		cursor: not-allowed;
		opacity: 0.5;
	}

	.segmented-control-item:disabled:hover {
		color: #6b7280;
	}

	/* Large size */
	.segmented-control.large {
		padding: 0.25rem;
	}

	.segmented-control.large .segmented-control-item {
		padding: 0.5rem 1rem;
		line-height: inherit;
	}

	/* Dark mode styles */
	/* The selected segment is cut out of the track in the page colour */
	:global(.dark) .segmented-control-background {
		background-color: var(--page-bg);
		box-shadow: none;
	}

	:global(.dark) .segmented-control-item {
		color: #9ca3af;
	}

	:global(.dark) .segmented-control-item:hover {
		color: #d1d5db;
	}

	:global(.dark) .segmented-control-item:disabled:hover {
		color: #9ca3af;
	}

	:global(.dark) .segmented-control-item.selected {
		color: #f9fafb;
	}
</style>
