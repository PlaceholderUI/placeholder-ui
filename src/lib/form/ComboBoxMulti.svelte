<script lang="ts">
	import { fade } from 'svelte/transition';
	import { tick } from 'svelte';
	import type { ComboBoxGroup, ComboBoxItem } from '#lib/models/ComboBoxItem.js';
	import Icon from '#lib/icon/Icon.svelte';
	import check from '#lib/icon/check.svg?raw';
	import type { ComboBoxItemSnippet } from './comboBoxCore.svelte.js';

	interface Props {
		filterString: string;
		values: ComboBoxItem[];
		groupedOptions: ComboBoxGroup[];
		loading: boolean;
		open: boolean;
		hideNoResults: boolean;
		loadingText: string;
		onSelection: (value: ComboBoxItem) => void;
		htmlElement?: HTMLElement;
		onkeydown?: (e: KeyboardEvent) => void;
		/** Custom row content for each option (not used for the synthetic "add" row) */
		item?: ComboBoxItemSnippet;
		/**
		 * Id of the listbox element, for the host field's `aria-controls`. Options get
		 * `{id}-opt-{index}` (index across all groups). Generated when omitted.
		 */
		id?: string;
		/** Id of the element that labels the listbox (e.g. the FormGroup label, `{id}-label`) */
		labelledby?: string;
		/** Accessible name for the listbox, used when `labelledby` is not set or not found */
		label?: string;
		/** Several options can be selected at once (sets `aria-multiselectable`) */
		multiple?: boolean;
		/**
		 * Id of the keyboard-highlighted option, or `undefined` when none (bindable, read-only).
		 * Hosts put it on the focused field as `aria-activedescendant` while the list is open.
		 */
		activeDescendant?: string;
	}

	const uid = $props.id();

	let {
		filterString = '',
		values = [],
		groupedOptions = [],
		loading = false,
		open = $bindable(false),
		hideNoResults = false,
		loadingText = '',
		onSelection,
		htmlElement = $bindable(undefined),
		onkeydown = undefined,
		item = undefined,
		id = undefined,
		labelledby = undefined,
		label = undefined,
		multiple = false,
		activeDescendant = $bindable(undefined)
	}: Props = $props();

	let listboxId = $derived(id || `${uid}-listbox`);

	let selectedIndex = $state(-1);
	let error = $state('');

	let selecting = $state(false);
	let flattenedOptions: ComboBoxItem[] = $derived(groupedOptions.flatMap((group) => group.items));

	/** Index of each group's first option in `flattenedOptions` */
	let groupOffsets: number[] = $derived.by(() => {
		let offset = 0;
		return groupedOptions.map((group) => {
			const start = offset;
			offset += group.items.length;
			return start;
		});
	});

	let showNoResults = $derived(!!filterString && flattenedOptions.length === 0);
	/** The option list is shown (not replaced by a loading, error or no-results message) */
	let showList = $derived(!loading && !error && !showNoResults);

	$effect(() => {
		if (open && flattenedOptions.length > 0) {
			selectedIndex = flattenedOptions.findIndex((x) => !x.disabled);
		}
	});

	function optionId(index: number) {
		return `${listboxId}-opt-${index}`;
	}

	$effect(() => {
		activeDescendant =
			open && showList && selectedIndex >= 0 && selectedIndex < flattenedOptions.length
				? optionId(selectedIndex)
				: undefined;
	});

	function isSelected(option: ComboBoxItem) {
		return !option.isAddNew && values.some((x) => x.value == option.value);
	}

	// Polite status text. Starts empty and is filled after a short pause, so the region exists
	// before its first message (and fast typing doesn't queue an announcement per keystroke).
	let statusMessage = $derived.by(() => {
		if (loading) return loadingText || 'Loading…';
		if (error) return error;
		if (showNoResults) return 'No results found';
		const count = flattenedOptions.length;
		// An empty list with no filter (e.g. async options not fetched yet) has nothing to report
		if (count === 0) return '';
		return `${count} ${count === 1 ? 'result' : 'results'}`;
	});
	let statusText = $state('');

	$effect(() => {
		const message = open ? statusMessage : '';
		const timer = setTimeout(() => (statusText = message), 300);
		return () => clearTimeout(timer);
	});

	function performSelection(item: ComboBoxItem) {
		if (item.disabled) return;
		onSelection(item);
	}

	/** Next enabled index in the given direction, or the current index if there is none */
	function nextEnabledIndex(step: 1 | -1) {
		for (let i = selectedIndex + step; i >= 0 && i < flattenedOptions.length; i += step) {
			if (!flattenedOptions[i].disabled) return i;
		}
		return selectedIndex;
	}

	/** Keep the highlighted option visible: focus stays in the field, so nothing scrolls it */
	function scrollActiveIntoView() {
		tick().then(() => {
			if (selectedIndex < 0) return;
			document.getElementById(optionId(selectedIndex))?.scrollIntoView({ block: 'nearest' });
		});
	}

	export function handleKeyDown(e: KeyboardEvent) {
		error = '';
		if (e.key == 'ArrowUp') {
			e.preventDefault();
			selecting = true;
			selectedIndex = nextEnabledIndex(-1);
			scrollActiveIntoView();
		} else if (e.key == 'ArrowDown') {
			e.preventDefault();
			selecting = true;
			selectedIndex = nextEnabledIndex(1);
			scrollActiveIntoView();
		} else if (e.key == 'Enter') {
			e.preventDefault();
			if (selectedIndex >= 0 && selectedIndex < flattenedOptions.length) {
				performSelection(flattenedOptions[selectedIndex]);
			}
		} else if (e.key == 'Escape') {
			e.preventDefault();
			selecting = false;
			open = false;
		}

		onkeydown?.(e);
	}
</script>

{#snippet optionRow(option: ComboBoxItem, globalIndex: number)}
	{const localClasses = $derived([selectedIndex === globalIndex ? 'selected p-2' : 'p-2'])}
	{const selected = $derived(isSelected(option))}
	<!-- Not focusable: focus stays in the host field, which points at the highlighted option
	     with aria-activedescendant. Clicks still select (see the mousedown handler below). -->
	<button
		type="button"
		id={optionId(globalIndex)}
		tabindex="-1"
		class="combobox-item {localClasses.join(' ')} {option.class}"
		role="option"
		aria-selected={selected}
		aria-disabled={option.disabled || undefined}
		disabled={option.disabled}
		onclick={() => {
			performSelection(option);
			selectedIndex = globalIndex;
		}}
	>
		{#if option.component}
			{const Component = $derived(option.component)}
			<Component {option} {...option.componentProps} />
		{:else if item && !option.isAddNew}
			{@render item(option, {
				selected: values.some((x) => x.value == option.value),
				active: selectedIndex === globalIndex,
				disabled: !!option.disabled,
				filter: filterString
			})}
		{:else}
			{#if values.filter((x) => x.value == option.value).length}
				<span class="check-icon" aria-hidden="true"><Icon size="1rem" svg={check} /></span>
			{/if}
			{option.label}
		{/if}
	</button>
{/snippet}

{#if open}
	<!-- Pressing inside the popup must not move focus out of the host field (which would also
	     close the popup before the click lands); the click itself still selects. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		bind:this={htmlElement}
		class="combobox-multi"
		transition:fade={{ duration: 150 }}
		onmousedown={(e) => e.preventDefault()}
	>
		{#if loading}
			{#if loadingText}
				<div class="p-2">{loadingText}</div>
			{:else}
				<div class="p-2">Loading...</div>
			{/if}
		{:else if error}
			<div class="p-2">{error}</div>
		{:else if showNoResults}
			{#if !hideNoResults}
				<div class="p-2 no-results">No results found</div>
			{/if}
		{/if}
		<!-- Always rendered (hidden while a message shows) so the field's aria-controls resolves.
		     tabindex=-1 keeps the scroll container out of the Tab order: with no focusable options,
		     browsers otherwise make an overflowing scroller a Tab stop. -->
		<div
			id={listboxId}
			class="combobox-multi-panel"
			role="listbox"
			tabindex="-1"
			aria-labelledby={labelledby || undefined}
			aria-label={label || undefined}
			aria-multiselectable={multiple ? 'true' : undefined}
			hidden={!showList}
		>
			{#if showList}
				{#each groupedOptions as group, groupIndex}
					{#if group.label?.length && group.showGroupName !== false}
						{const headingId = $derived(`${listboxId}-group-${groupIndex}`)}
						<div role="group" aria-labelledby={headingId}>
							<div class="group-label" id={headingId} role="presentation">{group.label}</div>
							{#each group.items as option, localIndex}
								{@render optionRow(option, groupOffsets[groupIndex] + localIndex)}
							{/each}
						</div>
					{:else}
						{#each group.items as option, localIndex}
							{@render optionRow(option, groupOffsets[groupIndex] + localIndex)}
						{/each}
					{/if}
				{/each}
			{/if}
		</div>
		<div class="visually-hidden" role="status">{statusText}</div>
	</div>
{/if}

<style>
	/* .item {
		&:hover,
		&.selected {
			@apply bg-main-border;
			@apply text-accent;
		}
	} */

	.combobox-multi {
		position: relative;
		width: 100%;
		z-index: 50;
		border-radius: var(--ui-radius);
		overflow: hidden;
		border: 1px solid var(--main-border-color);
		background-color: var(--input-bg-color);
		/* absolute w-full z-50 rounded overflow-hidden
			border border-main-border bg-input */
	}

	.combobox-multi-panel {
		overflow: auto;
		/* --ui-floating-max-height is set by the floating action to the room left
		   on the chosen side, so long lists shrink rather than run off-screen */
		max-height: min(20rem, var(--ui-floating-max-height, 20rem));
		border: 1px solid var(--border-color);
		border-top: none;
		/* max-h-80 overflow-auto */
	}

	.combobox-multi-panel[hidden] {
		display: none;
	}

	.combobox-item {
		width: 100%;
		display: flex;
		align-items: center;
		text-align: left;
		background-color: transparent;
		color: var(--text-color);
		border: none;
		font-size: 1rem;
		cursor: pointer;
		gap: 0.5rem;
		/* item w-full flex items-center text-left */
	}

	.check-icon {
		display: inline-flex;
		flex-shrink: 0;
	}

	.p-2 {
		padding: 0.5rem;
	}

	.combobox-item.selected,
	.combobox-item:hover:not(:disabled) {
		background-color: var(--border-color);
		color: rgb(var(--accent-color-rgb));
	}

	.combobox-item:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.seperator {
		height: 1px;
		background-color: var(--border-color);
		margin: 0.5rem 0;
	}

	.group-label {
		font-weight: bold;
		padding: 0.5rem;
		background-color: #f6f6f6;
		color: rgb(var(--accent-color-rgb));
	}

	.no-results {
		color: var(--text-color);
		border: 1px solid var(--border-color);
		border-top: none;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	:global(.dark) {
		.group-label {
			background: var(--ui-primary);
			color: white;
		}
	}
</style>
