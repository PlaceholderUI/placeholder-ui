<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { clickOutside } from '#lib/util/ClickOutside.js';
	import { floating } from '#lib/util/Floating.js';
	import type {
		ComboBoxGroup,
		ComboBoxItem,
		FetchFunctionType,
		RetrieveLabelFunctionType,
		SearchFunctionType
	} from '#lib/models/ComboBoxItem.js';
	import { ComboBoxMultiCore } from './comboBoxCore.svelte.js';
	import type { ComboBoxFilterFunction, ComboBoxItemSnippet } from './comboBoxCore.svelte.js';
	import ComboBoxMulti from './ComboBoxMulti.svelte';
	import FormGroup from '#lib/form/FormGroup.svelte';
	import Icon from '#lib/icon/Icon.svelte';
	import Loader from '#lib/ui/Loader.svelte';
	import { useDialogEvents } from '#lib/ui/DialogEvents.svelte.js';
	import selectorSvg from '#lib/icon/selector.svg?raw';
	import Textbox from '#lib/form/Textbox.svelte';
	import Badge from '#lib/ui/Badge.svelte';
	import ActionIcon from '#lib/ui/ActionIcon.svelte';
	import { iconX } from '#lib/icon/index.js';
	import { announce } from '#lib/util/Announce.js';
	import { onMount, tick, type Snippet } from 'svelte';

	const autoName = `selectmulti-${crypto.randomUUID()}`;
	/**
	 * Id of the trigger button (the FormGroup labels it, as `{uid}-label`). The listbox is
	 * `{uid}-listbox`, the trigger's value text `{uid}-value` and the error text `{uid}-error`.
	 */
	const uid = $props.id();
	const listboxId = `${uid}-listbox`;
	const valueId = `${uid}-value`;
	const errorId = `${uid}-error`;

	export interface SelectMultiProps {
		/** HTML name attribute for the select (falls back to label, then auto-generated) */
		name?: string;
		/** Label text displayed above the select */
		label?: string;
		/** Array of selected values (bindable) */
		values?: string[];
		/**
		 * Array of full selected item objects (bindable). Can be passed initially to preset
		 * the selection with known labels — no `values` or retrieveLabelFunction needed.
		 */
		rawValues?: ComboBoxItem[];
		/** Placeholder text when no values are selected */
		placeholder?: string;
		/** CSS classes for the select element */
		class?: string;
		/** CSS classes for the container element */
		containerClass?: string;
		/** Disable the select */
		disabled?: boolean;
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/** Show error state styling */
		showError?: boolean;
		/** Error message to display */
		errorText?: string;
		/** Auto-focus on mount (first dialog open only) */
		autofocus?: boolean;
		/** Auto-focus on every dialog open */
		autofocusDialog?: boolean;
		/** Enable search/filter within options */
		allowSearch?: boolean;
		/** Hide "no results" message when search finds nothing */
		hideNoResults?: boolean;
		/** Close dropdown after selecting an option */
		closeOnSelection?: boolean;
		/** Text shown while loading options */
		loadingText?: string;
		/** Flat list of selectable options */
		options?: ComboBoxItem[];
		/** Options organized into groups */
		groupedOptions?: ComboBoxGroup[];
		/** Position of the tooltip */
		tooltipLocation?: 'top' | 'bottom' | 'left' | 'right';
		/** Async function to fetch options */
		fetchFunction?: FetchFunctionType | null;
		/** Async function to search/filter options */
		searchFunction?: SearchFunctionType | null;
		/** Async function to retrieve labels for values */
		retrieveLabelFunction?: RetrieveLabelFunctionType | null;
		/** Rich tooltip content using a Svelte snippet */
		tooltipContent?: Snippet;
		/** Simple tooltip text */
		tooltipText?: string;
		/** Callback when selection changes (returns value strings) */
		onchange?: (e: string[]) => void;
		/** Callback when selection changes (returns full item objects) */
		onchangeRaw?: (e: ComboBoxItem[]) => void;
		/** Custom local filter: return whether an option matches the typed text. Replaces the
		 * default case-insensitive label match. Not used with `searchFunction`. */
		filter?: ComboBoxFilterFunction;
		/** Item fields to search besides `label` with the default filter, e.g. `['value']` or
		 * `['description', 'componentProps.email']` (dotted paths reach nested values) */
		searchFields?: string[];
		/** Custom content for each option row (e.g. a preview or extra fields). Receives the
		 * option and its state. Rendered inside the option button, so no interactive content. */
		item?: ComboBoxItemSnippet;
	}

	let {
		name,
		label = '',
		values = $bindable([]),
		rawValues = $bindable([]),
		placeholder = '\u00a0', // non-breaking space to prevent the height collapsing
		class: classes = '',
		containerClass = '',
		disabled = false,
		required = false,
		showError = false,
		errorText = '',
		autofocus = false,
		autofocusDialog = false,
		allowSearch = false,
		hideNoResults = false,
		closeOnSelection = false,
		loadingText = '',
		options = [],
		groupedOptions = [],
		tooltipLocation = 'top',
		fetchFunction = null,
		searchFunction = null,
		retrieveLabelFunction = null,
		tooltipContent,
		tooltipText,
		onchange,
		onchangeRaw,
		filter = undefined,
		searchFields = undefined,
		item = undefined
	}: SelectMultiProps = $props();

	let resolvedName = $derived((name || label || autoName).replace(/[^a-zA-Z0-9_\-:.]/g, '_'));
	let computedAllowSearch = $derived(searchFunction ? true : allowSearch);

	let internalValues: string[] = $state([]);
	let filterString = $state('');

	if (values === null || values === undefined) values = [];
	if (rawValues === null || rawValues === undefined) rawValues = [];
	// Callers may preset the selection by passing only rawValues — adopt their values
	if (values.length === 0 && rawValues.length > 0) values = rawValues.map((r) => r.value);

	const core = new ComboBoxMultiCore({
		getFilter: () => filter,
		getSearchFields: () => searchFields,
		getOptions: () => options,
		getGroupedOptions: () => groupedOptions,
		getFetchFunction: () => fetchFunction,
		getSearchFunction: () => searchFunction,
		getRetrieveLabelFunction: () => retrieveLabelFunction,
		getValues: () => values,
		setValues: (v) => (values = v),
		setRawValues: (r) => (rawValues = r),
		initialRawValues: [...rawValues],
		clearUnknownStatic: true,
		onValuesCleared: () => {
			internalValues = [...values];
			onchange?.(values);
			onchangeRaw?.(rawValues);
		},
		onRawValuesResolved: (raw) => onchangeRaw?.(raw),
		// Re-apply the active filter so a mid-search options swap doesn't drop results
		onOptionsChanged: () => {
			if (filterString) onFilterChange(filterString);
		}
	});

	let open = $state(false);
	let hideCombobox = $state(false);

	let isEmpty: boolean = $derived(rawValues?.length === 0);

	onMount(() => {
		if (autofocus) {
			tick().then(() => {
				focus();
			});
		}
	});

	useDialogEvents({
		onFirstOpen: () => {
			if (autofocus) {
				// Focus the input when dialog opens
				setTimeout(() => {
					focus();
				}, 150);
			}
		},
		onOpen: () => {
			if (autofocusDialog) {
				// Focus the input every time dialog opens
				setTimeout(() => {
					focus();
				}, 150);
			}
		}
	});

	function focus() {
		open = true;
		// Without a search box the trigger is the field that drives the list
		tick().then(() => (computedAllowSearch ? focusTextbox() : buttonElement?.focus()));
	}

	// Select any leftover filter text on reopen so typing replaces it
	function focusTextbox() {
		const input = textboxElement as HTMLInputElement | undefined;
		input?.focus();
		input?.select();
	}

	$effect(() => {
		const currentValues = values || [];
		const currentInternalValues = internalValues || [];

		const arraysAreDifferent =
			currentValues.length !== currentInternalValues.length ||
			currentValues.some((value, index) => value !== currentInternalValues[index]);

		if (arraysAreDifferent) {
			internalValues = [...currentValues];
			const selfChanged = core.preloadValues();
			// preloadValues fires its own callbacks when it drops invalid values; don't double-notify
			if (!selfChanged) {
				onchangeRaw?.(rawValues);
			}
		}
	});

	function onSelection(selectedValue: ComboBoxItem) {
		// Find the actual option in allOptions to ensure we're working with the correct reference
		const optionIndex = core.allGroups
			.flatMap((x) => x.items)
			.findIndex((opt) => opt.value === selectedValue.value);
		const actualOption =
			optionIndex !== -1 ? core.allGroups.flatMap((x) => x.items)[optionIndex] : selectedValue;

		actualOption.selected = !actualOption.selected;

		if (actualOption.selected && !values.includes(actualOption.value)) {
			values = [...values, actualOption.value];
			rawValues = [...rawValues, actualOption];
		} else if (!actualOption.selected) {
			values = values.filter((value) => value !== actualOption.value);
			rawValues = rawValues.filter((rawValue) => rawValue.value !== actualOption.value);
		}

		internalValues = [...values];

		onchange?.(values);
		onchangeRaw?.(rawValues);

		announce(`${values.includes(actualOption.value) ? 'Added' : 'Removed'} ${actualOption.label}`);

		if (closeOnSelection) {
			open = false;
		}
		if (textboxElement) {
			(textboxElement as HTMLInputElement).select();
		}
	}

	function onFilterChange(value: string) {
		if (searchFunction && value) {
			core.search(value, () => {
				open = true;
				hideCombobox = false;
			});
		} else {
			core.cancelSearch();
			core.filterLocal(value);
			hideCombobox = false;
		}
	}

	let comboBoxEl: ReturnType<typeof ComboBoxMulti> | undefined = $state(undefined);
	let containerElement: HTMLElement | undefined = $state(undefined);
	let textboxElement: HTMLElement | undefined = $state(undefined);
	let buttonElement: HTMLElement | undefined = $state(undefined);
	/** The visible field box: the trigger plus the chips and clear button drawn over it */
	let fieldElement: HTMLElement | undefined = $state(undefined);
	let comboBoxKeyDown: ((e: KeyboardEvent) => void) | undefined = $state(undefined);
	/** Id of the highlighted option, from the listbox */
	let activeDescendant: string | undefined = $state(undefined);
	let listOpen = $derived(open && !hideCombobox);

	function openList() {
		open = true;
		if (computedAllowSearch) tick().then(focusTextbox);
	}

	/** Keys on the trigger button (a select-only combobox) */
	function onTriggerKeyDown(e: KeyboardEvent) {
		if (!open) {
			// ArrowDown / ArrowUp (with or without Alt) open the list; Enter and Space click
			if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
				e.preventDefault();
				openList();
			}
			return;
		}
		if (e.key === ' ' && !computedAllowSearch) {
			// Space toggles the highlighted option instead of clicking (closing) the trigger
			e.preventDefault();
			comboBoxEl?.handleKeyDown?.(new KeyboardEvent('keydown', { key: 'Enter' }));
			return;
		}
		onKeyDown(e);
	}

	/** Stop a Space that toggled an option from also clicking the trigger on release */
	function onTriggerKeyUp(e: KeyboardEvent) {
		if (e.key === ' ' && open && !computedAllowSearch) e.preventDefault();
	}

	function onKeyDown(e: KeyboardEvent) {
		if (!open) return;

		if (e.key === 'Escape') {
			e.preventDefault();
			// The search field lives in the panel, which unmounts on close; put focus back on
			// the field's button rather than letting it drop to <body>.
			const hadFocus = !!(
				containerElement?.contains(document.activeElement) ||
				textboxElement?.contains(document.activeElement)
			);
			open = false;
			if (hadFocus) tick().then(() => buttonElement?.focus({ preventScroll: true }));
		} else if (comboBoxKeyDown) {
			comboBoxKeyDown(e);
		}

		comboBoxEl?.handleKeyDown?.(e);
	}

	/**
	 * The list isn't in the tab order (focus stays in the field), so close it when focus leaves
	 * the field for another element, e.g. on Tab. Ignores focus moving nowhere (relatedTarget
	 * null), which clickOutside handles for mouse users.
	 */
	function onFocusOut(e: FocusEvent) {
		const next = e.relatedTarget as Node | null;
		if (open && next && !containerElement?.contains(next)) open = false;
	}

	function closePopover(e: MouseEvent) {
		if (textboxElement && textboxElement.contains(e.target as HTMLElement)) return;
		// The trigger toggles the list itself; the chips and clear button handle their own clicks
		if (fieldElement?.contains(e.target as HTMLElement)) return;

		open = false;
	}

	/**
	 * A click on the FormGroup label would click (toggle) the trigger it labels. Focus the
	 * trigger instead, like the label of a native <select>.
	 */
	function onLabelClick(e: MouseEvent) {
		const target = e.target as Element | null;
		if (!target?.closest?.(`label[for="${uid}"]`)) return;
		e.preventDefault();
		buttonElement?.focus();
	}

	/** Focus the field after the focused chip or clear button was removed */
	function refocusField() {
		tick().then(() => {
			if (document.activeElement && document.activeElement !== document.body) return;
			if (open && computedAllowSearch) focusTextbox();
			else buttonElement?.focus({ preventScroll: true });
		});
	}

	function removeChip(value: ComboBoxItem) {
		onSelection(value);
		open = false;
		refocusField();
	}

	function clearAll() {
		values = [];
		internalValues = [];
		rawValues = [];

		onchange?.(values);
		onchangeRaw?.(rawValues);

		core.allGroups.flatMap((x) => x.items).forEach((x) => (x.selected = false));
		announce('All selections removed');
		refocusField();
	}

	/** The trigger's value, read after the label as its accessible name */
	let valueText = $derived.by(() => {
		if (core.preloading) return 'Loading...';
		if (isEmpty) return placeholder.trim();
		return rawValues.map((x) => x.label).join(', ');
	});

	const extraClasses: string[] = $derived.by(() => {
		const classes = [];
		if (open) classes.push('!border-accent');
		if (computedAllowSearch && open && !isEmpty) classes.push('border-b-0 rounded-b-none');
		if (disabled) classes.push('disabled');
		if (showError) classes.push('show-error');

		return classes;
	});
</script>

<!-- The capture listener only redirects a click on the label to focusing the trigger -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
	class={[
		`select-container ${containerClass}`,
		{ 'mb-[1px]': computedAllowSearch && open && !isEmpty }
	]}
	bind:this={containerElement}
	onfocusout={onFocusOut}
	onclickcapture={onLabelClick}
>
	<FormGroup id={uid} {label} {required} {tooltipContent} {tooltipLocation}>
		<!-- The trigger covers the whole box; the chips' remove buttons and the clear button sit
		     above it as siblings, since interactive content can't be nested in a button. -->
		<div class="select {extraClasses} {classes}" bind:this={fieldElement}>
			<button
				type="button"
				id={uid}
				bind:this={buttonElement}
				onclick={() => {
					if (open) open = false;
					else openList();
				}}
				onkeydown={onTriggerKeyDown}
				onkeyup={onTriggerKeyUp}
				name={resolvedName}
				disabled={core.preloading || disabled}
				class="select-trigger"
				role="combobox"
				aria-labelledby={label ? `${uid}-label ${valueId}` : valueId}
				aria-haspopup="listbox"
				aria-expanded={open}
				aria-controls={listOpen ? listboxId : undefined}
				aria-activedescendant={listOpen && !computedAllowSearch ? activeDescendant : undefined}
				aria-required={required || undefined}
				aria-invalid={showError || undefined}
				aria-describedby={showError && errorText ? errorId : undefined}
			>
				<span class="sr-only" id={valueId}>{valueText}</span>
			</button>
			{#if isEmpty || core.preloading}
				<span class="placeholder" aria-hidden="true">
					{core.preloading ? 'Loading...' : placeholder}
				</span>
			{:else}
				<div class="selected-items">
					{#each rawValues as value}
						{#if disabled}
							<Badge>{value.label}</Badge>
						{:else}
							<Badge deleteLabel={`Remove ${value.label}`} ondelete={() => removeChip(value)}>
								{value.label}
							</Badge>
						{/if}
					{/each}
				</div>
			{/if}
			{#if core.preloading || core.searching}
				<div class="loader">
					<Loader inline sizeOverride="1.125rem" />
				</div>
			{:else if open && !isEmpty}
				<div class="btn-clear-container">
					<ActionIcon
						variant="secondary-subtle"
						svg={iconX}
						size="0.75rem"
						ariaLabel="Clear all"
						onclick={clearAll}
					/>
				</div>
			{:else}
				<div class="select-icon">
					<Icon svg={selectorSvg} size="1rem" />
				</div>
			{/if}
		</div>
	</FormGroup>
	{#if open}
		<!-- Rendered in the top layer so a scrolling Dialog body cannot clip it -->
		<div
			class="select-panel"
			{@attach fromAction(
				floating,
				() =>
					({ anchor: () => containerElement, placement: 'bottom-start', matchWidth: true }) as const
			)}
		>
			<div class="select-panel-inner" {@attach fromAction(clickOutside, () => closePopover)}>
				{#if computedAllowSearch}
					<Textbox
						bind:value={filterString}
						class="w-full !border-accent {!isEmpty ? 'border-t-0 rounded-t-none' : ''}"
						bind:textboxElement
						placeholder="Start typing to search..."
						disabled={core.preloading}
						autocomplete="off"
						aria-label={label ? `Search ${label}` : 'Search options'}
						role="combobox"
						aria-autocomplete="list"
						aria-expanded={listOpen}
						aria-controls={listOpen ? listboxId : undefined}
						aria-activedescendant={listOpen ? activeDescendant : undefined}
						oninput={() => onFilterChange(filterString)}
						onkeydown={onKeyDown}
					/>
				{/if}
				<ComboBoxMulti
					bind:this={comboBoxEl}
					bind:activeDescendant
					id={listboxId}
					labelledby={label ? `${uid}-label` : undefined}
					label={label || undefined}
					multiple
					{filterString}
					values={rawValues}
					{onSelection}
					onkeydown={comboBoxKeyDown}
					groupedOptions={core.filteredGroups}
					open={open && !hideCombobox}
					loading={core.searching}
					{hideNoResults}
					{loadingText}
					{item}
				/>
			</div>
		</div>
	{/if}
	{#if showError && errorText}
		<div class="text-error text-xs" id={errorId}>{errorText}</div>
	{/if}
</div>

<style>
	.select-container {
		position: relative;
	}

	.select {
		font-size: 1rem;
		line-height: 1.5rem;
		position: relative;
		display: flex;
		flex-wrap: wrap;
		padding: 0.25rem 0.5rem;
		border-radius: var(--ui-radius);
		text-align: left;
		background-color: var(--input-bg-color);
		color: var(--text-color);
		border-color: var(--border-color);
		cursor: pointer;
		width: 100%;
		align-items: center;
		border: 1px solid var(--border-color);
		padding-right: 2rem;
		/* relative flex flex-wrap gap-x-1 gap-y-1 text-base rounded py-1 px-2 text-left focus:outline-none
				bg-input border border-main-border focus-visible:border-accent
				placeholder:text-zinc-400 dark:placeholder:text-neutral-500
				disabled:bg-main-border disabled:cursor-not-allowed */
	}

	/* The trigger fills the box (behind the chips), so a click anywhere in it toggles the list */
	.select-trigger {
		position: absolute;
		inset: 0;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: inherit;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: inherit;
	}

	.select-trigger:focus {
		outline: 2px solid transparent;
		outline-offset: 2px;
	}

	.select:has(> .select-trigger:focus) {
		border-color: var(--accent-color);
	}

	.select-icon {
		position: absolute;
		right: 0.5rem;
		width: 1rem;
		display: flex;
		pointer-events: none;
	}

	.btn-clear-container {
		position: absolute;
		line-height: 0;
		right: 0.4rem;
	}

	.select-btn-clear {
		border-radius: var(--ui-radius-sm);
		padding: 0.25rem;
	}

	/* Position, width and top-layer promotion come from the floating attachment */
	.select-panel {
		z-index: 70;
	}

	.select-panel-inner {
		position: relative;
		width: 100%;
	}

	.placeholder {
		color: var(--placeholder-color);
		pointer-events: none;
	}

	.disabled {
		opacity: 0.5;
		cursor: not-allowed;
		background-color: var(--border-color);
	}

	/* Above the trigger; only the remove buttons take clicks, the rest falls through to it */
	.selected-items {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		pointer-events: none;
	}

	.selected-items :global(.badge-button) {
		pointer-events: auto;
	}

	.loader {
		position: absolute;
		right: 0.65rem;
		width: 1rem;
		top: 0.375rem;
		pointer-events: none;
	}

	.show-error {
		border-color: var(--danger-text);
	}

	.text-error {
		color: var(--danger-text);
	}
</style>
