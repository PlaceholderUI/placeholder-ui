<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type StepperOrientation = 'horizontal' | 'vertical';
	export type StepperVariant = 'primary' | 'accent' | 'tertiary';
	export type StepperSize = 'sm' | 'md';
	/**
	 * Display state of a step: steps before the active one are `complete`, steps after it are
	 * `upcoming`, and a step with `error` set is `error` wherever it is
	 */
	export type StepperStepStatus = 'complete' | 'active' | 'upcoming' | 'error';

	export interface StepperStep {
		/** Unique value identifying the step */
		value: string;
		/** Step title */
		label: string;
		/** Secondary text shown under the label */
		description?: string;
		/**
		 * Raw SVG string shown in the indicator instead of the step number until the step is
		 * complete. Do NOT use external/user input - it will be executed in the browser
		 */
		icon?: string;
		/** Show the step as failed, wherever it is in the sequence */
		error?: boolean;
		/** Stop users selecting the step by clicking it. `next()` and `prev()` still move onto it */
		disabled?: boolean;
	}

	export interface StepperPanelContext {
		/** The step being rendered */
		step: StepperStep;
		/** Zero-based position of the step */
		index: number;
		/** Display state of the step */
		status: StepperStepStatus;
		/** Whether this is the active step */
		active: boolean;
		/** Whether this is the first step */
		first: boolean;
		/** Whether this is the last step */
		last: boolean;
		/** Move to the next step. Does nothing on the last step */
		next: () => void;
		/** Move to the previous step. Does nothing on the first step */
		prev: () => void;
		/** Move to the step with the given value */
		goTo: (value: string) => void;
	}
</script>

<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import Icon from '#lib/icon/Icon.svelte';
	import { iconCheck, iconX } from '#lib/icon/index.js';
	import { beforeMatch } from '#lib/util/BeforeMatch.js';
	import { tick } from 'svelte';

	export interface StepperProps {
		/** Steps to display, in order */
		steps: StepperStep[];
		/** Value of the active step (bindable). Defaults to the first step */
		activeStep?: string;
		/**
		 * `horizontal` lays the steps out in a row with the panel below them; in a narrow container
		 * only the active step keeps its label. `vertical` stacks them, with the panel under the
		 * active step
		 */
		orientation?: StepperOrientation;
		/** Colour of completed and active steps */
		variant?: StepperVariant;
		/** Size of the step indicators and text */
		size?: StepperSize;
		/**
		 * Only let users click back to earlier steps, not jump ahead, so steps are completed in
		 * order. When false, any step can be clicked
		 */
		linear?: boolean;
		/** Let users select steps by clicking them. When false the steps are a read-only display */
		clickable?: boolean;
		/** Show every step as complete, e.g. once the final step has been submitted */
		completed?: boolean;
		/** Accessible name for the list of steps */
		ariaLabel?: string;
		/** Callback when the active step changes */
		onchange?: (value: string) => void;
		/**
		 * Content for each step: below the steps when horizontal, under the active step when
		 * vertical. Receives the step and `next` / `prev` / `goTo` for navigation buttons. Only the
		 * active step's panel is rendered unless `renderHidden` is set
		 */
		panel?: Snippet<[context: StepperPanelContext]>;
		/**
		 * Render every step's `panel`, keeping inactive ones hidden, so all content is in the page
		 * (and the SSR HTML) and keeps its state across step changes. Panels of steps the user could
		 * click to use `hidden="until-found"`, so the browser's find-in-page can reveal them and
		 * switches to that step
		 */
		renderHidden?: boolean;
		/** Additional CSS classes */
		class?: string;
	}

	let {
		steps,
		activeStep = $bindable(''),
		orientation = 'horizontal',
		variant = 'primary',
		size = 'md',
		linear = true,
		clickable = true,
		completed = false,
		ariaLabel,
		onchange,
		panel,
		renderHidden = false,
		class: classes = ''
	}: StepperProps = $props();

	const uid = $props.id();
	let rootRef: HTMLDivElement;
	let triggerRefs = $state<(HTMLButtonElement | null)[]>([]);
	let panelRefs = $state<(HTMLDivElement | null)[]>([]);

	// Falls back to the first step here as well as in the effect below, so SSR marks it active too
	const activeIndex = $derived(
		steps.findIndex((step) => step.value === (activeStep || steps[0]?.value))
	);
	const iconSize = $derived(size === 'sm' ? '0.875rem' : '1.125rem');

	$effect(() => {
		if (!activeStep && steps.length > 0) {
			activeStep = steps[0].value;
		}
	});

	function statusOf(index: number): StepperStepStatus {
		if (steps[index].error) return 'error';
		if (completed || index < activeIndex) return 'complete';
		return index === activeIndex ? 'active' : 'upcoming';
	}

	function isSelectable(index: number): boolean {
		if (!clickable || steps[index].disabled) return false;
		return !linear || completed || index <= activeIndex;
	}

	function select(index: number) {
		const step = steps[index];
		if (!step || index === activeIndex) return;

		const hadFocus = rootRef?.contains(document.activeElement) ?? false;
		activeStep = step.value;
		onchange?.(step.value);

		// The control that changed step (e.g. a Next button in the old panel) may now be gone or
		// hidden; move focus to the new step rather than letting it drop back to the page
		if (hadFocus) {
			tick().then(() => {
				const focused = document.activeElement;
				if (!focused || !rootRef.contains(focused) || focused.closest('[hidden]')) {
					(panelRefs[index] ?? triggerRefs[index])?.focus();
				}
			});
		}
	}

	/** Move to the next step. Does nothing on the last step */
	export function next() {
		if (activeIndex < steps.length - 1) select(activeIndex + 1);
	}

	/** Move to the previous step. Does nothing on the first step */
	export function prev() {
		if (activeIndex > 0) select(activeIndex - 1);
	}

	/** Move to the step with the given value */
	export function goTo(value: string) {
		select(steps.findIndex((step) => step.value === value));
	}

	function panelContext(step: StepperStep, index: number): StepperPanelContext {
		return {
			step,
			index,
			status: statusOf(index),
			active: index === activeIndex,
			first: index === 0,
			last: index === steps.length - 1,
			next,
			prev,
			goTo
		};
	}
</script>

{#snippet stepHeader(step: StepperStep, index: number, status: StepperStepStatus)}
	<span class="stepper-indicator" aria-hidden="true">
		{#if status === 'error'}
			<Icon svg={iconX} size={iconSize} />
		{:else if status === 'complete'}
			<Icon svg={iconCheck} size={iconSize} />
		{:else if step.icon}
			<Icon svg={step.icon} size={iconSize} />
		{:else}
			{index + 1}
		{/if}
	</span>
	<span class="stepper-text">
		<span class="stepper-label" id="{uid}-label-{index}">
			{step.label}
			{#if status === 'complete' || status === 'error'}
				<span class="sr-only">({status === 'error' ? 'error' : 'completed'})</span>
			{/if}
		</span>
		{#if step.description}
			<span class="stepper-description">{step.description}</span>
		{/if}
	</span>
{/snippet}

{#snippet stepPanel(step: StepperStep, index: number)}
	{const isActive = $derived(index === activeIndex)}
	{#if panel && (isActive || renderHidden)}
		<div
			bind:this={panelRefs[index]}
			class="stepper-panel"
			role="group"
			aria-labelledby="{uid}-label-{index}"
			tabindex="-1"
			hidden={isActive ? undefined : isSelectable(index) ? 'until-found' : true}
			{@attach fromAction(beforeMatch, () => () => select(index))}
		>
			{@render panel(panelContext(step, index))}
		</div>
	{/if}
{/snippet}

<div bind:this={rootRef} class="pui-stepper {orientation} size-{size} variant-{variant} {classes}">
	<ol class="stepper-steps" aria-label={ariaLabel}>
		{#each steps as step, index (step.value)}
			{const status = $derived(statusOf(index))}
			{const isActive = $derived(index === activeIndex)}
			<li class={[`stepper-step status-${status}`, { current: isActive, disabled: step.disabled }]}>
				{#if isSelectable(index)}
					<button
						type="button"
						bind:this={triggerRefs[index]}
						class="stepper-trigger"
						aria-current={isActive ? 'step' : undefined}
						onclick={() => select(index)}
					>
						{@render stepHeader(step, index, status)}
					</button>
				{:else}
					<div class="stepper-trigger" aria-current={isActive ? 'step' : undefined}>
						{@render stepHeader(step, index, status)}
					</div>
				{/if}

				{#if index < steps.length - 1}
					<span
						class={['stepper-connector', { filled: completed || index < activeIndex }]}
						aria-hidden="true"
					></span>
				{/if}

				{#if orientation === 'vertical'}
					{@render stepPanel(step, index)}
				{/if}
			</li>
		{/each}
	</ol>

	{#if orientation === 'horizontal' && panel}
		<div class="stepper-panels">
			{#each steps as step, index (step.value)}
				{@render stepPanel(step, index)}
			{/each}
		</div>
	{/if}
</div>

<style>
	.pui-stepper {
		/* Sizing (md) */
		--stepper-indicator: 2rem;
		--stepper-indicator-font: 0.875rem;
		--stepper-label-font: 0.9375rem;
		--stepper-description-font: 0.8125rem;
		--stepper-pad: 0.375rem;
		--stepper-text-gap: 0.625rem;
		--stepper-line-gap: 0.25rem;

		/* Colours (primary) */
		--stepper-color: var(--ui-primary);
		--stepper-contrast: var(--ui-primary-contrast-color);
		--stepper-text: var(--ui-primary-text-color);
		--stepper-ring: rgba(var(--ui-primary-rgbc), 0.15);
	}

	.size-sm {
		--stepper-indicator: 1.5rem;
		--stepper-indicator-font: 0.75rem;
		--stepper-label-font: 0.8125rem;
		--stepper-description-font: 0.75rem;
		--stepper-pad: 0.25rem;
		--stepper-text-gap: 0.5rem;
	}

	.variant-accent {
		--stepper-color: var(--ui-accent);
		--stepper-contrast: var(--ui-accent-contrast-color);
		--stepper-text: var(--ui-accent-text-color);
		--stepper-ring: rgba(var(--ui-accent-rgbc), 0.35);
	}

	.variant-tertiary {
		--stepper-color: var(--ui-tertiary);
		--stepper-contrast: var(--ui-tertiary-contrast-color);
		--stepper-text: var(--ui-tertiary-text-color);
		--stepper-ring: rgba(var(--ui-tertiary-rgbc), 0.4);
	}

	/* The dark primary is unreadable on dark surfaces, so it follows the accent (as Tabs does) */
	:global(.dark) .variant-primary,
	:global(.dark) .variant-accent {
		--stepper-color: var(--ui-accent);
		--stepper-contrast: var(--ui-accent-contrast-color);
		--stepper-text: var(--ui-accent);
		--stepper-ring: rgba(var(--ui-accent-rgbc), 0.25);
	}

	:global(.dark) .variant-tertiary {
		--stepper-text: var(--ui-tertiary);
		--stepper-ring: rgba(var(--ui-tertiary-rgbc), 0.25);
	}

	.stepper-steps {
		display: flex;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.stepper-step {
		position: relative;
		min-width: 0;
	}

	.stepper-trigger {
		display: flex;
		align-items: flex-start;
		gap: var(--stepper-text-gap);
		max-width: 100%;
		box-sizing: border-box;
		margin: 0;
		padding: var(--stepper-pad);
		border: none;
		border-radius: var(--ui-radius-sm);
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
	}

	button.stepper-trigger {
		cursor: pointer;
	}

	button.stepper-trigger:hover {
		background: var(--hover-bg);
	}

	button.stepper-trigger:focus-visible {
		outline: 0.125rem solid var(--ui-focus-color);
		outline-offset: 0.125rem;
	}

	.stepper-step.disabled .stepper-trigger {
		opacity: 0.5;
		cursor: not-allowed;
	}

	/* ---- Indicator ---- */

	.stepper-indicator {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		box-sizing: border-box;
		width: var(--stepper-indicator);
		height: var(--stepper-indicator);
		border: 2px solid var(--border-color);
		border-radius: 999px;
		color: var(--label-color);
		font-size: var(--stepper-indicator-font);
		font-weight: 600;
		line-height: 1;
		font-variant-numeric: tabular-nums;
		transition:
			background-color 0.2s ease-in-out,
			border-color 0.2s ease-in-out,
			color 0.2s ease-in-out,
			box-shadow 0.2s ease-in-out;
	}

	.current .stepper-indicator {
		border-color: var(--stepper-color);
		color: var(--stepper-text);
		box-shadow: 0 0 0 4px var(--stepper-ring);
	}

	.status-complete .stepper-indicator {
		border-color: var(--stepper-color);
		background-color: var(--stepper-color);
		color: var(--stepper-contrast);
	}

	.status-error .stepper-indicator {
		border-color: var(--danger-bg);
		background-color: var(--danger-bg);
		color: #fff;
	}

	.current.status-error .stepper-indicator {
		box-shadow: 0 0 0 4px var(--danger-bg-subtle);
	}

	/* ---- Text ---- */

	.stepper-text {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 0.125rem;
		min-width: 0;
		min-height: var(--stepper-indicator);
	}

	.stepper-label {
		font-size: var(--stepper-label-font);
		font-weight: 500;
		line-height: 1.25;
		color: var(--text-color);
	}

	.status-upcoming .stepper-label {
		color: var(--label-color);
	}

	.current .stepper-label {
		font-weight: 600;
		color: var(--text-color);
	}

	.status-error .stepper-label {
		color: var(--danger-text);
	}

	.stepper-description {
		font-size: var(--stepper-description-font);
		line-height: 1.25;
		color: var(--label-color);
	}

	/* ---- Connector ---- */

	.stepper-connector {
		display: block;
		border-radius: 999px;
		background-color: var(--border-color);
		transition: background-color 0.2s ease-in-out;
	}

	.stepper-connector.filled {
		background-color: var(--stepper-color);
	}

	/* ---- Horizontal ---- */

	.horizontal {
		/* Lets the steps collapse to indicators when the stepper itself is narrow */
		container: pui-stepper / inline-size;
	}

	.horizontal .stepper-steps {
		align-items: flex-start;
		overflow-x: auto;
		/* Room for the focus outline, which the scroll container would otherwise clip */
		margin: -0.25rem;
		padding: 0.25rem;
	}

	.horizontal .stepper-step {
		display: flex;
		align-items: flex-start;
		flex: 1 1 auto;
	}

	.horizontal .stepper-step:last-child {
		flex: 0 0 auto;
	}

	.horizontal .stepper-trigger {
		flex-shrink: 0;
	}

	.horizontal .stepper-text {
		white-space: nowrap;
	}

	.horizontal .stepper-connector {
		flex: 1 1 auto;
		min-width: 1.5rem;
		height: 2px;
		margin-top: calc(var(--stepper-pad) + var(--stepper-indicator) / 2 - 1px);
		margin-inline: 0.25rem;
	}

	.stepper-panels {
		margin-top: 1rem;
	}

	@container pui-stepper (max-width: 36rem) {
		.stepper-step:not(.current) .stepper-text {
			position: absolute;
			width: 1px;
			height: 1px;
			min-height: 0;
			margin: -1px;
			overflow: hidden;
			clip: rect(0, 0, 0, 0);
			white-space: nowrap;
		}
	}

	/* ---- Vertical ---- */

	.vertical .stepper-steps {
		flex-direction: column;
	}

	.vertical .stepper-step:not(:last-child) {
		padding-bottom: 0.75rem;
	}

	.vertical .stepper-connector {
		position: absolute;
		left: calc(var(--stepper-pad) + var(--stepper-indicator) / 2 - 1px);
		top: calc(var(--stepper-pad) + var(--stepper-indicator) + var(--stepper-line-gap));
		bottom: calc(var(--stepper-line-gap) - var(--stepper-pad));
		width: 2px;
	}

	/* Indented to line up with the label. Hidden panels keep an (empty) box, so no padding */
	.vertical .stepper-panel:not([hidden]) {
		padding: 0.5rem 0 0.25rem
			calc(var(--stepper-pad) + var(--stepper-indicator) + var(--stepper-text-gap));
	}

	/* ---- Panel ---- */

	/* Only focused from script after a step change, so screen readers continue from the new
	   content; a ring around the whole panel would just be noise */
	.stepper-panel:focus {
		outline: none;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	@media (prefers-reduced-motion: reduce) {
		.stepper-indicator,
		.stepper-connector {
			transition: none;
		}
	}
</style>
