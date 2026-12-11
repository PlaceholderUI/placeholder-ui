<script lang="ts">
	import type { ProgressBarVariant } from './ProgressBarVariant.js';

	export interface ProgressBarSegment {
		/** Percentage width of this segment (0-100). All segments should sum to <= 100. */
		value: number;
		/** Color variant for this segment */
		variant?: ProgressBarVariant;
		/** Label text displayed inside the segment */
		label?: string;
	}

	export interface ProgressBarProps {
		/** Current progress value (0-100). Used in simple mode. */
		value?: number;
		/** Color variant for simple mode */
		variant?: ProgressBarVariant;
		/** Label text displayed centered on the filled portion */
		label?: string;
		/** Array of segments for multi-segment mode. Overrides value/variant/label when provided. */
		segments?: ProgressBarSegment[];
		/** Height of the bar */
		size?: 'sm' | 'md' | 'lg';
		/** Whether the bar has rounded ends */
		rounded?: boolean;
		/** Whether to animate width changes */
		animated?: boolean;
		/** Additional CSS classes */
		class?: string;
		/**
		 * Accessible name for the progress bar (aria-label). Ignored when `ariaLabelledby` is set.
		 * Defaults to "Progress" when neither this nor `ariaLabelledby` is given.
		 */
		ariaLabel?: string;
		/** Id(s) of the element(s) that name the progress bar (aria-labelledby), e.g. a heading. */
		ariaLabelledby?: string;
		/**
		 * Text announced for the current value (aria-valuetext). Defaults to `label` in simple mode
		 * and to a list of the segments (e.g. "Done 40%, In progress 20%") in multi-segment mode.
		 */
		ariaValuetext?: string;
	}

	let {
		value = 0,
		variant = 'primary',
		label = undefined,
		segments = undefined,
		size = 'md',
		rounded = true,
		animated = true,
		class: classes = '',
		ariaLabel = undefined,
		ariaLabelledby = undefined,
		ariaValuetext = undefined
	}: ProgressBarProps = $props();

	const clamp = (n: number) => Math.min(100, Math.max(0, Number.isFinite(n) ? n : 0));

	let clampedValue = $derived(clamp(value));
	let isMultiSegment = $derived(segments !== undefined && segments.length > 0);

	/** Overall value reported to assistive technology: the clamped sum of all segments. */
	let currentValue = $derived(
		isMultiSegment && segments
			? clamp(segments.reduce((sum, s) => sum + clamp(s.value), 0))
			: clampedValue
	);

	/** Spoken segment text: the label, with the percentage appended unless the label has one. */
	function segmentText(segment: ProgressBarSegment): string {
		const percent = `${Math.round(clamp(segment.value))}%`;
		const text = segment.label?.trim();
		if (!text) return percent;
		return text.includes('%') ? text : `${text} ${percent}`;
	}

	let valueText = $derived(
		ariaValuetext ||
			(isMultiSegment && segments
				? segments.map(segmentText).join(', ')
				: label?.trim()
					? label
					: undefined)
	);

	let accessibleLabel = $derived(ariaLabelledby ? undefined : ariaLabel || 'Progress');
</script>

<div
	class="progress-bar size-{size} {rounded ? 'rounded' : ''} {classes}"
	role="progressbar"
	aria-label={accessibleLabel}
	aria-labelledby={ariaLabelledby || undefined}
	aria-valuenow={currentValue}
	aria-valuemin={0}
	aria-valuemax={100}
	aria-valuetext={valueText}
>
	{#if isMultiSegment && segments}
		{#each segments as segment}
			<div
				class="segment {segment.variant ?? 'primary'} {animated ? 'animated' : ''}"
				style="width: {clamp(segment.value)}%"
			>
				{#if segment.label}
					<span class="label" aria-hidden="true">{segment.label}</span>
				{/if}
			</div>
		{/each}
	{:else}
		<div class="fill {variant} {animated ? 'animated' : ''}" style="width: {clampedValue}%">
			{#if label}
				<span class="label" aria-hidden="true">{label}</span>
			{/if}
		</div>
	{/if}
</div>

<style>
	.progress-bar {
		width: 100%;
		background-color: var(--border-color);
		overflow: hidden;
		display: flex;
	}

	.rounded {
		border-radius: 9999px;
	}

	.size-sm {
		height: 0.5rem;
	}

	.size-md {
		height: 1.25rem;
	}

	.size-lg {
		height: 1.75rem;
	}

	.fill,
	.segment {
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		white-space: nowrap;
		min-width: 0;
	}

	.animated {
		transition: width 0.4s ease-in-out;
	}

	.label {
		font-weight: 600;
		line-height: 1;
		text-overflow: ellipsis;
		overflow: hidden;
	}

	.size-sm .label {
		font-size: 0.5rem;
		padding: 0 0.125rem;
	}

	.size-md .label {
		font-size: 0.75rem;
		padding: 0 0.5rem;
	}

	.size-lg .label {
		font-size: 0.875rem;
		padding: 0 0.625rem;
	}

	/* Variant colors */
	.primary {
		background-color: var(--ui-primary);
		color: var(--ui-primary-contrast-color);
	}

	.accent {
		background-color: var(--ui-accent);
		color: var(--ui-accent-contrast-color);
	}

	.tertiary {
		background-color: var(--ui-tertiary);
		color: var(--ui-tertiary-contrast-color);
	}

	.danger {
		background-color: var(--danger-bg);
		color: #fff;
	}

	.secondary {
		background-color: var(--accent-color);
		color: #fff;
	}

	:global(.dark) .secondary {
		color: var(--ui-primary);
	}
</style>
