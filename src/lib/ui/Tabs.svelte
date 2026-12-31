<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import type { ComboBoxItem } from '#lib/models/ComboBoxItem.js';
	import Tooltip, { type TooltipLocation } from '#lib/ui/Tooltip.svelte';
	import { beforeMatch } from '#lib/util/BeforeMatch.js';
	import { onMount, type Snippet } from 'svelte';

	export interface TabsProps {
		/**
		 * Available tab options. `class` is added to the tab button (style it with `:global()`),
		 * a divider is drawn between neighbouring tabs whose `groupName` differs, `tooltip`
		 * is shown on hover/focus, and `disabled` keeps the tab visible (and its tooltip working)
		 * but unselectable
		 */
		tabOptions: ComboBoxItem[];
		/** Accessible name for the tab list, e.g. "Permission level" */
		ariaLabel?: string;
		/** Currently active tab value (bindable) */
		activeTab?: string;
		/** Use solid background instead of transparent */
		solidBg?: boolean;
		/** Preferred position of tab tooltips */
		tooltipLocation?: TooltipLocation;
		/** Callback when active tab changes */
		onchange?: (newValue: string) => void;
		/**
		 * Content for each tab, rendered below the bar. Receives the tab option and whether it is
		 * active. Only the active tab's panel is rendered unless `renderHidden` is set
		 */
		panel?: Snippet<[option: ComboBoxItem, active: boolean]>;
		/**
		 * Render every tab's `panel`, keeping inactive ones hidden with `hidden="until-found"`, so
		 * all content is in the page (and the SSR HTML), keeps its state across tab switches, and
		 * can be found with the browser's find-in-page, which switches to the matching tab
		 */
		renderHidden?: boolean;
	}

	let {
		tabOptions,
		ariaLabel,
		activeTab = $bindable(''),
		solidBg = false,
		tooltipLocation = 'top',
		onchange,
		panel,
		renderHidden = false
	}: TabsProps = $props();
	const uid = $props.id();
	let containerRef: HTMLDivElement;
	let scrollRef: HTMLDivElement;
	let buttonElements = $state<HTMLButtonElement[]>([]);
	let underlineStyle = $state('');

	// Initialize activeTab to the first enabled tab if empty
	$effect(() => {
		if (!activeTab && tabOptions && tabOptions.length > 0) {
			const first = tabOptions.find((o) => !o.disabled);
			if (first) activeTab = first.value;
		}
	});

	// Calculate selected index for background positioning using derived state
	const selectedIndex = $derived(
		tabOptions.findIndex((tabOptions) => tabOptions.value === activeTab)
	);

	// Roving tabindex: the selected tab is the bar's one tab stop (first enabled tab if none is)
	const focusIndex = $derived(
		selectedIndex >= 0 ? selectedIndex : tabOptions.findIndex((o) => !o.disabled)
	);

	const tabId = (index: number) => `${uid}-tab-${index}`;
	const panelId = (index: number) => `${uid}-panel-${index}`;

	onMount(() => {
		// recalculate 10 times on startup to ensure underline is positioned correctly
		for (let i = 0; i < 10; i++) {
			setTimeout(() => {
				if (selectedIndex >= 0 && buttonElements[selectedIndex]) {
					recalculateUnderline();
				}
			}, 100 * i);
		}
	});

	// Update underline position and size based on selected element
	$effect(() => {
		if (selectedIndex >= 0 && buttonElements[selectedIndex] && containerRef) {
			recalculateUnderline();
			scrollSelectedIntoView();
		}
	});

	function recalculateUnderline() {
		const selectedButton = buttonElements[selectedIndex];
		const containerRect = containerRef.getBoundingClientRect();
		const buttonRect = selectedButton.getBoundingClientRect();

		const offsetLeft = buttonRect.left - containerRect.left;
		const width = buttonRect.width;

		underlineStyle = `left: ${offsetLeft}px; width: ${width}px;`;
	}

	// Scroll the bar (not the page) so the selected tab is fully visible
	function scrollSelectedIntoView() {
		const selectedButton = buttonElements[selectedIndex];
		const scrollRect = scrollRef.getBoundingClientRect();
		const buttonRect = selectedButton.getBoundingClientRect();

		if (buttonRect.left < scrollRect.left) {
			scrollRef.scrollLeft -= scrollRect.left - buttonRect.left;
		} else if (buttonRect.right > scrollRect.right) {
			scrollRef.scrollLeft += buttonRect.right - scrollRect.right;
		}
	}

	function setValue(newValue: any) {
		if (tabOptions.find((o) => o.value === newValue)?.disabled) return;
		activeTab = newValue;
		onchange?.(newValue);
	}

	// Arrow keys / Home / End move between enabled tabs and select them (automatic activation)
	function handleKeydown(event: KeyboardEvent, index: number) {
		const count = tabOptions.length;
		let step: number;
		let start: number;
		switch (event.key) {
			case 'ArrowRight':
				step = 1;
				start = index;
				break;
			case 'ArrowLeft':
				step = -1;
				start = index;
				break;
			case 'Home':
				step = 1;
				start = -1;
				break;
			case 'End':
				step = -1;
				start = count;
				break;
			default:
				return;
		}
		event.preventDefault();
		for (let i = 1; i <= count; i++) {
			const next = (((start + step * i) % count) + count) % count;
			if (!tabOptions[next].disabled) {
				buttonElements[next]?.focus();
				setValue(tabOptions[next].value);
				return;
			}
		}
	}
</script>

<div class="tabs-scroll" bind:this={scrollRef}>
	<div class="tabs" role="tablist" aria-label={ariaLabel} bind:this={containerRef}>
		{#each tabOptions as option, index}
			{const isSelected = $derived(option.value === activeTab)}
			{const hasPanel = $derived(!!panel && (isSelected || renderHidden))}

			{#if index > 0 && (option.groupName ?? '') !== (tabOptions[index - 1].groupName ?? '')}
				<span class="tab-divider" aria-hidden="true"></span>
			{/if}
			{#snippet tabButton()}
				<button
					type="button"
					role="tab"
					id={tabId(index)}
					aria-selected={isSelected}
					aria-controls={hasPanel ? panelId(index) : undefined}
					aria-disabled={option.disabled ? 'true' : undefined}
					tabindex={index === focusIndex ? 0 : -1}
					bind:this={buttonElements[index]}
					class="tab-item {isSelected ? 'selected' : ''} {solidBg ? 'solid' : ''} {option.class ??
						''}"
					onclick={() => setValue(option.value)}
					onkeydown={(e) => handleKeydown(e, index)}
				>
					{option.label}
				</button>
			{/snippet}

			{#if option.tooltip}
				<Tooltip text={option.tooltip} location={tooltipLocation}>
					{@render tabButton()}
				</Tooltip>
			{:else}
				{@render tabButton()}
			{/if}
		{/each}
		<div class="tab-underline" style={underlineStyle} aria-hidden="true"></div>
	</div>
</div>

{#if panel}
	<!-- One wrapper: hidden="until-found" panels still get an (empty) box, which would add gaps -->
	<div class="tab-panels">
		{#each tabOptions as option, index (option.value)}
			{const isSelected = $derived(option.value === activeTab)}
			{#if isSelected || renderHidden}
				<div
					class="tab-panel"
					role="tabpanel"
					id={panelId(index)}
					aria-labelledby={tabId(index)}
					tabindex="0"
					hidden={isSelected ? undefined : option.disabled ? true : 'until-found'}
					{@attach fromAction(beforeMatch, () => () => setValue(option.value))}
				>
					{@render panel(option, isSelected)}
				</div>
			{/if}
		{/each}
	</div>
{/if}

<style>
	.tabs-scroll {
		display: inline-block;
		max-width: 100%;
		vertical-align: bottom;
		overflow-x: auto;
		overflow-y: hidden;
	}

	.tabs {
		position: relative;
		display: inline-flex;
		border-bottom: 1px solid #e5e7eb;
		user-select: none;
	}

	/* Tooltip wrappers are inline-block; flex keeps the button flush with the bar */
	.tabs > :global(.tooltip-v2-container),
	.tabs > :global(.tooltip-v2-container > .tooltip-v2-trigger) {
		display: flex;
		flex-shrink: 0;
	}

	.tab-item {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.75rem 1.5rem;
		cursor: pointer;
		user-select: none;
		border: none;
		background: transparent;
		font-size: 0.875rem;
		font-weight: 500;
		color: #6b7280;
		transition: color 0.2s ease-in-out;
		z-index: 1;
		border-bottom: 2px solid transparent;
		flex-shrink: 0;
		white-space: nowrap;
	}

	.tab-divider {
		flex-shrink: 0;
		align-self: center;
		width: 1px;
		height: 1.25rem;
		background-color: var(--border-color);
	}

	.tab-item:hover:not([aria-disabled='true']) {
		color: #374151;
	}

	.tab-item.selected {
		color: var(--ui-primary-text-color);
	}

	.tab-item[aria-disabled='true'] {
		opacity: 50%;
		cursor: not-allowed;
	}

	.tab-underline {
		position: absolute;
		bottom: -1px;
		height: 2px;
		background-color: var(--ui-primary);
		transition: all 0.2s ease-in-out;
		z-index: 2;
	}

	.solid {
		background: var(--paper-body-bg);
	}

	/* Dark mode styles */
	:global(.dark) .tabs {
		border-bottom-color: #374151;
	}

	:global(.dark) .tab-item {
		color: #9ca3af;
	}

	:global(.dark) .tab-item:hover:not([aria-disabled='true']) {
		color: #d1d5db;
	}

	:global(.dark) .tab-item.selected {
		color: var(--ui-accent);
	}

	:global(.dark) .tab-underline {
		background-color: var(--ui-accent);
	}
</style>
