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
	import { ComboBoxCore } from './comboBoxCore.svelte.js';
	import type { ComboBoxFilterFunction, ComboBoxItemSnippet } from './comboBoxCore.svelte.js';
	import ComboBoxMulti from './ComboBoxMulti.svelte';
	import FormGroup from '#lib/form/FormGroup.svelte';
	import Icon from '#lib/icon/Icon.svelte';
	import Loader from '#lib/ui/Loader.svelte';
	import { useDialogEvents } from '#lib/ui/DialogEvents.svelte.js';
	import selectorSvg from '#lib/icon/selector.svg?raw';
	import { iconX, iconCopy } from '#lib/icon/index.js';
	import ActionIcon from '#lib/ui/ActionIcon.svelte';
	import { onMount, tick, type Snippet } from 'svelte';

	const autoName = `select-${crypto.randomUUID()}`;
	/** Id for the FormGroup (its label is `{uid}-label`) and the listbox (`{uid}-listbox`) */
	const uid = $props.id();
	const listboxId = `${uid}-listbox`;

	export interface SelectProps {
		/** HTML name attribute for the select (falls back to label, then auto-generated) */
		name?: string;
		/** Label text displayed above the select */
		label?: string;
		/** Selected value (bindable) */
		value?: string;
		/** Full selected item object */
		rawValue?: ComboBoxItem;
		/** Placeholder text when no value is selected */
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
		/** Async function to retrieve label for a value */
		retrieveLabelFunction?: RetrieveLabelFunctionType | null;
		/** Rich tooltip content using a Svelte snippet */
		tooltipContent?: Snippet;
		/** Simple tooltip text */
		tooltipText?: string;
		/** Callback when selection changes (returns value string) */
		onchange?: (e: string | undefined) => void;
		/** Callback when selection changes (returns full item object) */
		onchangeRaw?: (e: ComboBoxItem | undefined) => void;
		/** HTML autocomplete attribute for the input */
		autocomplete?: string;
		/** Custom local filter: return whether an option matches the typed text. Replaces the
		 * default case-insensitive label match. Not used with `searchFunction`. */
		filter?: ComboBoxFilterFunction;
		/** Item fields to search besides `label` with the default filter, e.g. `['value']` or
		 * `['description', 'componentProps.email']` (dotted paths reach nested values) */
		searchFields?: string[];
		/** Custom content for each option row (e.g. a preview or extra fields). Receives the
		 * option and its state. Rendered inside the option button, so no interactive content. */
		item?: ComboBoxItemSnippet;
		/** Accessible name for the field when there is no visible `label` (e.g. "Sort by").
		 * Ignored when `label` is set, so the visible label stays the name. */
		ariaLabel?: string;
	}

	let {
		name,
		label = '',
		value = $bindable(undefined),
		rawValue = undefined,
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
		autocomplete,
		filter = undefined,
		searchFields = undefined,
		item = undefined,
		ariaLabel = undefined
	}: SelectProps = $props();

	/** Element naming the field: the FormGroup label, else the hidden `ariaLabel` text */
	let nameId = $derived(label ? `${uid}-label` : ariaLabel ? `${uid}-name` : undefined);
	/** The trigger button is named by its label and its current value (or placeholder) */
	let buttonLabelledby = $derived([nameId, `${uid}-value`].filter(Boolean).join(' '));
	let errorId = $derived(showError && errorText ? `${uid}-error` : undefined);

	// Use derived for computed allowSearch
	let computedAllowSearch = $derived(searchFunction ? true : allowSearch);
	let resolvedName = $derived((name || label || autoName).replace(/[^a-zA-Z0-9_\-:.]/g, '_'));

	let internalValue = $state(value);
	let filterString = $state('');

	const core = new ComboBoxCore({
		getFilter: () => filter,
		getSearchFields: () => searchFields,
		getOptions: () => options,
		getGroupedOptions: () => groupedOptions,
		getValue: () => value,
		setValue: (v) => (value = v),
		setRawValue: (r) => (rawValue = r),
		getFetchFunction: () => fetchFunction,
		getSearchFunction: () => searchFunction,
		getRetrieveLabelFunction: () => retrieveLabelFunction,
		clearUnknownStatic: true,
		onValueCleared: () => {
			internalValue = undefined;
			onchange?.(undefined);
			onchangeRaw?.(undefined);
		},
		onRawValueResolved: (raw) => onchangeRaw?.(raw),
		// Re-apply the active filter so a mid-search options swap doesn't drop results
		onOptionsChanged: () => {
			if (filterString) onFilterChange(filterString);
		}
	});

	let open = $state(false);

	let isEmpty: boolean = $derived(rawValue === undefined);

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
		tick().then(focusTextbox);
	}

	// Select any leftover filter text on reopen so typing replaces it
	function focusTextbox() {
		const input = textboxElement as HTMLInputElement | undefined;
		input?.focus();
		input?.select();
	}

	$effect(() => {
		if (value !== internalValue) {
			internalValue = value;
			const selfCleared = core.preloadValues();
			// preloadValues fires its own callbacks on the clear path; don't double-notify
			if (!selfCleared) {
				onchangeRaw?.(rawValue);
			}
		}
	});

	function onSelection(selectedValue: ComboBoxItem) {
		core.allGroups.forEach((group) => {
			group.items.forEach((item) => {
				item.selected = item.value === selectedValue.value;
			});
		});

		value = selectedValue.value;
		internalValue = value;
		rawValue = selectedValue;

		onchange?.(value);
		onchangeRaw?.(rawValue);

		closeAndRefocus();
	}

	function onFilterChange(filterValue: string) {
		if (searchFunction && filterValue) {
			core.search(filterValue, () => (open = true));
		} else {
			core.cancelSearch();
			core.filterLocal(filterValue);
		}
	}

	let comboBoxEl: ReturnType<typeof ComboBoxMulti> | undefined = $state(undefined);
	let containerElement: HTMLElement | undefined = $state(undefined);
	let textboxElement: HTMLElement | undefined = $state(undefined);
	let buttonElement: HTMLElement | undefined = $state(undefined);
	let actionsElement: HTMLElement | undefined = $state(undefined);
	let comboBoxKeyDown: ((e: KeyboardEvent) => void) | undefined = $state(undefined);
	/** Id of the highlighted option, from the listbox */
	let activeDescendant: string | undefined = $state(undefined);

	/** Open the list (moving focus into the search input when search is on) */
	function openList() {
		open = true;
		if (computedAllowSearch) tick().then(focusTextbox);
	}

	function onKeyDown(e: KeyboardEvent) {
		if (!open) {
			// ArrowDown / Alt+ArrowDown / ArrowUp open a closed list (Enter and Space click the button)
			if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.ctrlKey && !e.metaKey) {
				e.preventDefault();
				openList();
			}
			return;
		}

		if (e.key === 'Escape') {
			e.preventDefault();
			closeAndRefocus();
		} else if (comboBoxKeyDown) {
			comboBoxKeyDown(e);
		}

		comboBoxEl?.handleKeyDown?.(e);
	}

	/**
	 * Close the list and put focus back on the field. With search on, the search input is
	 * removed on close, so focus moves to the button that replaces it instead of dropping to
	 * <body>.
	 */
	function closeAndRefocus() {
		const hadFocus = !!containerElement?.contains(document.activeElement);
		open = false;
		if (hadFocus) tick().then(() => buttonElement?.focus({ preventScroll: true }));
	}

	/**
	 * The list isn't in the tab order (focus stays in the field), so close it when focus leaves
	 * the field for another element, e.g. on Tab. Ignores focus moving nowhere (relatedTarget
	 * null, e.g. the field being swapped out), which clickOutside handles for mouse users.
	 */
	function onFocusOut(e: FocusEvent) {
		const next = e.relatedTarget as Node | null;
		if (open && next && !containerElement?.contains(next)) open = false;
	}

	function closePopover(e: MouseEvent) {
		if (textboxElement && textboxElement.contains(e.target as HTMLElement)) return;
		if (buttonElement && buttonElement.contains(e.target as HTMLElement)) return;
		if (actionsElement && actionsElement.contains(e.target as HTMLElement)) return;

		open = false;
	}

	/** Copy / clear buttons sit beside the field (not inside it), so Escape there closes too */
	function onActionsKeyDown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') {
			e.preventDefault();
			closeAndRefocus();
		}
	}

	/** Clear the selection and put focus back in the field (the clear button disappears) */
	function clearSelection() {
		internalValue = undefined;
		value = undefined;
		rawValue = undefined;
		if (computedAllowSearch) {
			filterString = '';
			core.filteredGroups = core.allGroups;
		}

		onchange?.(undefined);
		onchangeRaw?.(undefined);

		core.allGroups.flatMap((x) => x.items).forEach((x) => (x.selected = false));

		tick().then(() => (textboxElement ?? buttonElement)?.focus({ preventScroll: true }));
	}

	function copyCurrentValue() {
		if (rawValue?.label) {
			navigator.clipboard.writeText(rawValue.label).catch((err) => {
				console.error('Failed to copy text: ', err);
			});
		}
	}

	const extraClasses: string[] = $derived.by(() => {
		const classes = [];
		if (open) classes.push('!border-accent');
		if (disabled) classes.push('disabled');
		if (showError) classes.push('show-error');
		if (computedAllowSearch) classes.push('searchable');
		if (open && !isEmpty) classes.push('has-actions');

		return classes;
	});
</script>

{#snippet actions()}
	<!-- Beside the field, not inside it: a button can't contain other buttons -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="btn-clear-container" bind:this={actionsElement} onkeydown={onActionsKeyDown}>
		<ActionIcon
			variant="secondary-subtle"
			svg={iconCopy}
			size="0.75rem"
			ariaLabel="Copy value"
			onclick={(e: MouseEvent) => {
				copyCurrentValue();
				e.stopPropagation();
			}}
		/>
		<ActionIcon
			variant="secondary-subtle"
			svg={iconX}
			size="0.75rem"
			ariaLabel="Clear selection"
			onclick={(e: MouseEvent) => {
				clearSelection();
				e.stopPropagation();
			}}
		/>
	</div>
{/snippet}

<div class="select-container {containerClass}" bind:this={containerElement} onfocusout={onFocusOut}>
	<FormGroup
		id={uid}
		labelFor={false}
		{label}
		{required}
		{tooltipContent}
		{tooltipText}
		{tooltipLocation}
	>
		{#if computedAllowSearch && open}
			<div class="select-input-wrapper">
				<input
					bind:this={textboxElement}
					bind:value={filterString}
					oninput={() => onFilterChange(filterString)}
					onkeydown={onKeyDown}
					name={resolvedName}
					autocomplete={(autocomplete as any) ?? 'off'}
					disabled={core.preloading || disabled}
					placeholder={isEmpty ? placeholder : rawValue?.label || ''}
					class="select select-input {extraClasses} {classes}"
					type="search"
					role="combobox"
					aria-autocomplete="list"
					aria-haspopup="listbox"
					aria-expanded={open}
					aria-controls={open ? listboxId : undefined}
					aria-activedescendant={open ? activeDescendant : undefined}
					aria-labelledby={nameId}
					aria-required={required || undefined}
					aria-invalid={showError || undefined}
					aria-describedby={errorId}
				/>
				{#if core.preloading || core.searching}
					<div class="loader">
						<Loader inline sizeOverride="1.125rem" />
					</div>
				{:else if !isEmpty}
					{@render actions()}
				{:else}
					<div class="select-icon">
						<Icon svg={selectorSvg} size="1rem" />
					</div>
				{/if}
			</div>
		{:else}
			<div class="select-input-wrapper">
				<!-- Select-only combobox: named by the label plus the shown value (or placeholder) -->
				<button
					type="button"
					bind:this={buttonElement}
					onclick={() => {
						open = !open;
						if (open && computedAllowSearch) {
							tick().then(focusTextbox);
						}
					}}
					onkeydown={(e) => onKeyDown(e)}
					name={resolvedName}
					disabled={core.preloading || disabled}
					class="select {extraClasses} {classes}"
					role="combobox"
					aria-haspopup="listbox"
					aria-expanded={open}
					aria-controls={open ? listboxId : undefined}
					aria-activedescendant={open ? activeDescendant : undefined}
					aria-labelledby={buttonLabelledby}
					aria-required={required || undefined}
					aria-invalid={showError || undefined}
					aria-describedby={errorId}
				>
					{#if isEmpty}
						<span class="placeholder" id="{uid}-value">
							{core.preloading ? 'Loading...' : placeholder}
						</span>
					{:else if rawValue?.selectedComponent}
						{const DisplayComponent = $derived(rawValue.selectedComponent)}
						<!-- The custom display can hold extra text (email, status); name it by the label -->
						<span id="{uid}-value" hidden>{rawValue.label}</span>
						<DisplayComponent option={rawValue} {...rawValue.selectedComponentProps} />
					{:else}
						<span id="{uid}-value">
							{rawValue?.label}
						</span>
					{/if}
					{#if core.preloading || core.searching}
						<div class="loader">
							<Loader inline sizeOverride="1.125rem" />
						</div>
					{:else if !(open && !isEmpty)}
						<div class="select-icon">
							<Icon svg={selectorSvg} size="1rem" />
						</div>
					{/if}
				</button>
				{#if open && !isEmpty && !(core.preloading || core.searching)}
					{@render actions()}
				{/if}
			</div>
		{/if}
	</FormGroup>
	{#if !label && ariaLabel}
		<span id="{uid}-name" hidden>{ariaLabel}</span>
	{/if}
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
				<ComboBoxMulti
					bind:this={comboBoxEl}
					bind:activeDescendant
					id={listboxId}
					labelledby={nameId}
					label={label || ariaLabel || undefined}
					{filterString}
					values={rawValue ? [rawValue] : []}
					{onSelection}
					onkeydown={comboBoxKeyDown}
					groupedOptions={core.filteredGroups}
					{open}
					loading={core.searching}
					{hideNoResults}
					{loadingText}
					{item}
				/>
			</div>
		</div>
	{/if}
	{#if showError && errorText}
		<!-- FormGroup's `{id}-error` contract; the field points at it with aria-describedby -->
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
	}

	.select.has-actions {
		padding-right: 3.5rem;
	}

	.select.searchable {
		cursor: text;
	}

	.select:focus {
		border-color: var(--accent-color);
		outline: 2px solid transparent;
		outline-offset: 2px;
	}

	.select-input-wrapper {
		position: relative;
		width: 100%;
	}

	.select-input {
		cursor: text;
	}

	.select-icon {
		position: absolute;
		right: 0.5rem;
		top: 50%;
		transform: translateY(-50%);
		width: 1rem;
		display: flex;
		pointer-events: none;
	}

	.btn-clear-container {
		position: absolute;
		line-height: 0;
		right: 0.5rem;
		top: 50%;
		transform: translateY(-50%);
		display: flex;
		gap: 0.25rem;
	}

	.select-btn-clear {
		border-radius: var(--ui-radius-sm);
		padding: 0.25rem;
		right: 0.4rem;
	}

	/* Position, width and top-layer promotion come from the floating attachment */
	.select-panel {
		z-index: 70;
		border-top-left-radius: 0;
		border-top-right-radius: 0;
	}

	.select-panel-inner {
		position: relative;
		width: 100%;
	}

	.placeholder {
		color: var(--placeholder-color);
		/* text-zinc-400 dark:text-neutral-500 */
	}

	.disabled {
		opacity: 0.5;
		cursor: not-allowed;
		background-color: var(--border-color);
	}

	.loader {
		position: absolute;
		right: 0.65rem;
		top: 50%;
		transform: translateY(-50%);
		width: 1rem;
	}

	.show-error {
		border-color: var(--danger-text);
	}

	.text-error {
		color: var(--danger-text);
	}
</style>
