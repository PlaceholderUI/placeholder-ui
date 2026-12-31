<script module lang="ts">
	import type { ComboBoxItem } from '#lib/models/ComboBoxItem.js';

	export interface ComboBoxItemBuilderProps {
		/** Label text displayed above the builder */
		label?: string;
		/** Array of combo box items (bindable) */
		items?: ComboBoxItem[];
		/** Array of default selected values (bindable) */
		defaultValues?: string[];
		/** Header text for the label column */
		labelHeader?: string;
		/** Header text for the value column */
		valueHeader?: string;
		/** Placeholder for label input field (defaults to labelHeader) */
		labelPlaceholder?: string;
		/** Placeholder for value input field (defaults to valueHeader) */
		valuePlaceholder?: string;
		/** Hide the "Selected" column and skip default-value tracking */
		hideSelected?: boolean;
		/** Disable auto-copying the label into the value field */
		disableValueSync?: boolean;
		/** Hide the drag handles and disable reordering */
		disableReorder?: boolean;
		/** Allow multiple items to share the same value. Note: default-value tracking is keyed by value, so items sharing a value also share their selected state */
		allowDuplicateValues?: boolean;
		/** Additional CSS classes */
		class?: string;
		/** Callback when items or default values change */
		onchange?: (items: ComboBoxItem[], defaultValues: string[]) => void;
	}
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import ActionIcon from '#lib/ui/ActionIcon.svelte';
	import Icon from '#lib/icon/Icon.svelte';
	import Sortable from '#lib/ui/Sortable.svelte';
	import Checkbox from './Checkbox.svelte';
	import { iconGripVertical, iconTrash } from '#lib/icon/index.js';
	import FormGroup from './FormGroup.svelte';
	import { announce } from '#lib/util/Announce.js';

	let {
		label = '',
		items = $bindable([]),
		defaultValues = $bindable([]),
		labelHeader = 'Label',
		valueHeader = 'Value',
		labelPlaceholder = undefined,
		valuePlaceholder = undefined,
		hideSelected = false,
		disableValueSync = false,
		disableReorder = false,
		allowDuplicateValues = false,
		class: classes = '',
		onchange
	}: ComboBoxItemBuilderProps = $props();

	const uid = $props.id();

	let effectiveLabelPlaceholder = $derived(labelPlaceholder ?? labelHeader);
	let effectiveValuePlaceholder = $derived(valuePlaceholder ?? valueHeader);

	let labelInputEl: HTMLInputElement | undefined = $state(undefined);
	let itemLabelInputs: HTMLInputElement[] = $state([]);
	let itemValueInputs: HTMLInputElement[] = $state([]);
	// Keyed by row id: index-bound refs are not updated yet right after a reorder, which sent
	// focus to the wrong handle
	let handleEls: Record<number, HTMLElement | null> = $state({});
	let contentEl: HTMLElement | undefined = $state(undefined);

	type Field = 'label' | 'value';

	// Text typed into an item input that was rejected as a duplicate, keyed `${rowId}-${field}`.
	// The input keeps showing it, so it is flagged invalid and described by an error message.
	let duplicates: Record<string, string> = $state({});

	function errorKey(rowId: number, field: Field): string {
		return `${rowId}-${field}`;
	}

	function errorId(rowId: number, field: Field): string {
		return `${uid}-${rowId}-${field}-error`;
	}

	function duplicateMessage(field: Field, text: string): string {
		return `${field === 'label' ? labelHeader : valueHeader} "${text}" is already in use`;
	}

	function setDuplicate(index: number, field: Field, text: string) {
		const key = errorKey(rows[index].id, field);
		const isNew = !(key in duplicates);
		duplicates[key] = text;
		// Announce once when the field becomes invalid, not on every keystroke
		if (isNew) announce(duplicateMessage(field, text));
	}

	function clearDuplicate(index: number, field: Field) {
		const key = errorKey(rows[index].id, field);
		if (key in duplicates) delete duplicates[key];
	}

	/** Name used for an item in accessible labels and announcements */
	function itemName(item: ComboBoxItem, index: number): string {
		return item.label || item.value || `row ${index + 1}`;
	}

	// Rows give each item a stable key, so inputs keep focus while editing and rows can animate
	// when reordered. Edits replace the item object, so the items themselves can't be keys.
	interface Row {
		id: number;
		item: ComboBoxItem;
	}

	let nextId = 0;
	let rows: Row[] = $state(untrack(() => toRows(items, [])));

	function toRows(list: ComboBoxItem[], previous: Row[]): Row[] {
		return list.map((item, i) => ({ id: previous[i]?.id ?? nextId++, item }));
	}

	// Pick up changes made to `items` from outside (ids are kept by position)
	$effect.pre(() => {
		const current = items;
		untrack(() => {
			if (rows.length === current.length && rows.every((row, i) => row.item === current[i])) {
				return;
			}
			rows = toRows(current, rows);
			duplicates = {};
		});
	});

	/** Writes new rows back to `items`; call notifyChange() once defaults are updated too */
	function setRows(next: Row[]) {
		rows = next;
		items = next.map((row) => row.item);
	}

	function setItems(next: ComboBoxItem[]) {
		setRows(next.map((item, i) => ({ id: rows[i].id, item })));
	}

	// Typing in the empty bottom row immediately creates a real item and moves focus into it
	async function handleNewInput(
		field: 'label' | 'value',
		e: Event & { currentTarget: EventTarget & HTMLInputElement }
	) {
		const text = e.currentTarget.value;
		e.currentTarget.value = '';
		if (!text) return;

		const newItem: ComboBoxItem =
			field === 'label'
				? { label: text, value: disableValueSync ? '' : text }
				: { label: '', value: text };

		setRows([...rows, { id: nextId++, item: newItem }]);
		notifyChange();

		await tick();
		const input =
			field === 'label' ? itemLabelInputs[items.length - 1] : itemValueInputs[items.length - 1];
		input?.focus();
		input?.setSelectionRange(text.length, text.length);
	}

	// Check if a value already exists (excluding a specific index for editing)
	function valueExists(value: string, excludeIndex: number | undefined = undefined): boolean {
		return items.some((item, i) => item.value === value && i !== excludeIndex);
	}

	// Check if a label already exists (excluding a specific index for editing)
	function labelExists(label: string, excludeIndex: number | undefined = undefined): boolean {
		return items.some((item, i) => item.label === label && i !== excludeIndex);
	}

	async function removeItem(index: number) {
		const removedItem = items[index];
		const removedId = rows[index].id;
		const removedName = itemName(removedItem, index);
		setRows(rows.filter((_, i) => i !== index));
		delete duplicates[errorKey(removedId, 'label')];
		delete duplicates[errorKey(removedId, 'value')];

		// Remove from defaults if it was selected and no remaining item shares the value
		if (
			defaultValues.includes(removedItem.value) &&
			!items.some((item) => item.value === removedItem.value)
		) {
			defaultValues = defaultValues.filter((v) => v !== removedItem.value);
		}

		notifyChange();
		announce(`Removed ${removedName}`);

		// The focused remove button is gone: move focus to the row that took its place (or the
		// previous row, or the empty row when the list is now empty)
		await tick();
		const active = document.activeElement;
		if (active && active !== document.body) return;
		const buttons = contentEl?.querySelectorAll<HTMLElement>('.item-row .col-actions button');
		const target = buttons?.length ? buttons[Math.min(index, buttons.length - 1)] : labelInputEl;
		target?.focus();
	}

	function toggleDefault(value: string, checked: boolean) {
		if (checked) {
			defaultValues = [...defaultValues, value];
		} else {
			defaultValues = defaultValues.filter((v) => v !== value);
		}
		notifyChange();
	}

	function updateItemLabel(index: number, label: string) {
		// Don't allow duplicate labels
		if (labelExists(label, index)) {
			setDuplicate(index, 'label', label);
			return;
		}
		clearDuplicate(index, 'label');

		const currentItem = items[index];

		// Check if label and value were in sync (exact case-sensitive match)
		const wasInSync = !disableValueSync && currentItem.label === currentItem.value;

		// If they were in sync, also update the value to maintain exact match (if it wouldn't create a duplicate)
		if (wasInSync && (allowDuplicateValues || !valueExists(label, index))) {
			const oldValue = currentItem.value;
			setItems(items.map((item, i) => (i === index ? { ...item, label, value: label } : item)));
			// The value input now shows the synced value, so a rejected value is gone
			clearDuplicate(index, 'value');

			// Update defaults if the value was changed and no remaining item shares the old value
			if (defaultValues.includes(oldValue) && !items.some((item) => item.value === oldValue)) {
				defaultValues = defaultValues.map((v) => (v === oldValue ? label : v));
			}
		} else {
			setItems(items.map((item, i) => (i === index ? { ...item, label } : item)));
		}

		notifyChange();
	}

	function updateItemValue(index: number, newVal: string) {
		// Don't allow duplicate values
		if (!allowDuplicateValues && valueExists(newVal, index)) {
			setDuplicate(index, 'value', newVal);
			return;
		}
		clearDuplicate(index, 'value');

		const oldValue = items[index].value;
		setItems(items.map((item, i) => (i === index ? { ...item, value: newVal } : item)));

		// Update defaults if the value was changed and no remaining item shares the old value
		if (defaultValues.includes(oldValue) && !items.some((item) => item.value === oldValue)) {
			defaultValues = defaultValues.map((v) => (v === oldValue ? newVal : v));
		}

		notifyChange();
	}

	function notifyChange() {
		onchange?.(items, defaultValues);
	}

	function handleReorder(next: Row[]) {
		setRows(next);
		notifyChange();
	}

	async function moveItem(from: number, to: number) {
		if (to < 0 || to >= rows.length) return;
		const next = rows.slice();
		const [moved] = next.splice(from, 1);
		next.splice(to, 0, moved);
		handleReorder(next);
		announce(`Moved to position ${to + 1} of ${next.length}`);

		// The keyed row is moved in the DOM, which drops focus: put it back on the handle
		await tick();
		handleEls[moved.id]?.focus();
	}

	// Plain arrow keys move the row straight away. Sortable's own keyboard model (Space/Enter to
	// pick up, arrows to move, Space/Enter to drop) runs first on the item element and cancels
	// the keys it handles, so a picked-up row isn't moved twice.
	function handleGripKeyDown(e: KeyboardEvent, index: number) {
		if (e.defaultPrevented) return;
		if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
			e.preventDefault();
			moveItem(index, e.key === 'ArrowUp' ? index - 1 : index + 1);
		}
	}

	// Enter in an item row jumps back to the empty row for quick entry of the next item
	function handleItemKeyDown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			e.preventDefault();
			labelInputEl?.focus();
		}
	}

	// Computed output for display/copying
	let outputItems = $derived(
		items.map((item) => ({
			...item,
			selected: defaultValues.includes(item.value)
		}))
	);

	// Get labels for selected defaults
	let defaultLabels = $derived(
		defaultValues.map((v) => items.find((i) => i.value === v)?.label ?? v).join(', ')
	);
</script>

<div
	class="combobox-builder {classes}"
	role={label ? 'group' : undefined}
	aria-labelledby={label ? `${uid}-label` : undefined}
>
	{#if label}
		<!-- The builder is not a single labelable control: the group references the label -->
		<FormGroup {label} id={uid} labelFor={false}>
			<div></div>
		</FormGroup>
	{/if}

	<div
		bind:this={contentEl}
		class={['builder-content', { 'no-selected': hideSelected, reorderable: !disableReorder }]}
	>
		<!-- Header row: visual only, each input carries its column and row in its own name -->
		<div class="header-row" aria-hidden="true">
			{#if !disableReorder}
				<div class="col-handle"></div>
			{/if}
			{#if !hideSelected}
				<div class="col-default"></div>
			{/if}
			<div class="col-label">{labelHeader}</div>
			<div class="col-value">{valueHeader}</div>
			<div class="col-actions"></div>
		</div>

		<!-- Existing items -->
		<Sortable
			bind:items={rows}
			getKey={(row) => row.id}
			handle=".drag-handle"
			disabled={disableReorder}
			class="item-list"
			onChange={handleReorder}
			itemLabel={(row, index) => itemName(row.item, index)}
		>
			{#snippet children(row, index)}
				{const labelError = $derived(duplicates[errorKey(row.id, 'label')])}
				{const valueError = $derived(duplicates[errorKey(row.id, 'value')])}
				<div class="item-row">
					{#if !disableReorder}
						<span
							bind:this={handleEls[row.id]}
							class="col-handle drag-handle"
							role="button"
							tabindex="0"
							aria-label="Reorder {itemName(row.item, index)}"
							title="Drag to reorder"
							onkeydown={(e) => handleGripKeyDown(e, index)}
						>
							<Icon svg={iconGripVertical} size="1rem" />
						</span>
					{/if}
					{#if !hideSelected}
						<div class="col-default">
							<Checkbox
								checked={defaultValues.includes(row.item.value)}
								ariaLabel="Selected by default: {row.item.label || row.item.value || 'item'}"
								onchange={(checked) => toggleDefault(row.item.value, checked)}
							/>
						</div>
					{/if}
					<div class="col-label">
						<input
							bind:this={itemLabelInputs[index]}
							type="text"
							class="item-input"
							value={row.item.label}
							oninput={(e) => updateItemLabel(index, e.currentTarget.value)}
							onkeydown={handleItemKeyDown}
							placeholder={effectiveLabelPlaceholder}
							aria-label="{labelHeader}, row {index + 1}"
							aria-invalid={labelError !== undefined ? 'true' : undefined}
							aria-describedby={labelError !== undefined ? errorId(row.id, 'label') : undefined}
						/>
					</div>
					<div class="col-value">
						<input
							bind:this={itemValueInputs[index]}
							type="text"
							class="item-input"
							value={row.item.value}
							oninput={(e) => updateItemValue(index, e.currentTarget.value)}
							onkeydown={handleItemKeyDown}
							placeholder={effectiveValuePlaceholder}
							aria-label="{valueHeader}, row {index + 1}"
							aria-invalid={valueError !== undefined ? 'true' : undefined}
							aria-describedby={valueError !== undefined ? errorId(row.id, 'value') : undefined}
						/>
					</div>
					<div class="col-actions">
						<ActionIcon
							variant="danger-subtle"
							svg={iconTrash}
							size="1rem"
							onclick={() => removeItem(index)}
							tooltip="Remove item"
							ariaLabel="Remove {itemName(row.item, index)}"
						/>
					</div>
					{#if labelError !== undefined}
						<div class="row-error" id={errorId(row.id, 'label')}>
							{duplicateMessage('label', labelError)}
						</div>
					{/if}
					{#if valueError !== undefined}
						<div class="row-error" id={errorId(row.id, 'value')}>
							{duplicateMessage('value', valueError)}
						</div>
					{/if}
				</div>
			{/snippet}
		</Sortable>

		<!-- Add new item row -->
		<div class="add-row">
			{#if !disableReorder}
				<div class="col-handle"></div>
			{/if}
			{#if !hideSelected}
				<div class="col-default"></div>
			{/if}
			<div class="col-label">
				<input
					bind:this={labelInputEl}
					type="text"
					class="item-input new-input"
					oninput={(e) => handleNewInput('label', e)}
					placeholder={effectiveLabelPlaceholder}
					aria-label="New {labelHeader}"
				/>
			</div>
			<div class="col-value">
				<input
					type="text"
					class="item-input new-input"
					oninput={(e) => handleNewInput('value', e)}
					placeholder={effectiveValuePlaceholder}
					aria-label="New {valueHeader}"
				/>
			</div>
			<div class="col-actions"></div>
		</div>
	</div>

	<!-- Summary -->
	{#if items.length > 0}
		<div class="summary">
			<span class="summary-count">{items.length} item{items.length !== 1 ? 's' : ''}</span>
			{#if !hideSelected && defaultValues.length > 0}
				<span class="summary-default">
					Selected: {defaultLabels}
				</span>
			{/if}
		</div>
	{/if}
</div>

<style>
	.combobox-builder {
		width: 100%;
	}

	.builder-content {
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius-lg);
		overflow: hidden;
	}

	.no-selected .header-row,
	.no-selected .item-row,
	.no-selected .add-row {
		grid-template-columns: 1fr 1fr 2.5rem;
	}

	/* Rows carry their own padding and borders */
	.builder-content :global(.item-list) {
		gap: 0;
	}

	.reorderable .header-row,
	.reorderable .item-row,
	.reorderable .add-row {
		grid-template-columns: 1rem 1.5rem 1fr 1fr 2.5rem;
	}

	.reorderable.no-selected .header-row,
	.reorderable.no-selected .item-row,
	.reorderable.no-selected .add-row {
		grid-template-columns: 1rem 1fr 1fr 2.5rem;
	}

	.header-row {
		display: grid;
		grid-template-columns: 1.5rem 1fr 1fr 2.5rem;
		gap: 0.5rem;
		padding: 0.5rem 0.75rem;
		background-color: var(--input-bg-color);
		border-bottom: 1px solid var(--border-color);
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.025em;
	}

	.item-row,
	.add-row {
		display: grid;
		grid-template-columns: 1.5rem 1fr 1fr 2.5rem;
		gap: 0.5rem;
		padding: 0.5rem 0.75rem;
		align-items: center;
		border-bottom: 1px solid var(--border-color);
	}

	.item-row:last-of-type {
		border-bottom: 1px solid var(--border-color);
	}

	.add-row {
		background-color: rgba(var(--ui-primary-rgbc), 0.02);
		border-bottom: none;
	}

	.col-default {
		display: flex;
		justify-content: center;
		align-items: center;
	}

	.col-actions {
		display: flex;
		justify-content: center;
		align-items: center;
	}

	.drag-handle {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 100%;
		color: var(--text-muted);
		cursor: grab;
		border-radius: var(--ui-radius-sm);
		touch-action: none;
	}

	.drag-handle:hover {
		color: var(--text-color);
	}

	.drag-handle:active {
		cursor: grabbing;
	}

	.drag-handle:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: 1px;
	}

	.item-input {
		width: 100%;
		padding: 0.375rem 0.5rem;
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		background-color: var(--input-bg-color);
		color: var(--text-color);
		font-size: 0.875rem;
		transition:
			border-color 0.15s,
			box-shadow 0.15s;
	}

	.item-input:focus {
		outline: none;
		border-color: var(--accent-color);
	}

	/* Invalid: red border while unfocused. Focused, it keeps the accent focus border and adds a
	   red ring, so focus stays visible on the field being fixed. */
	.item-input[aria-invalid='true']:not(:focus) {
		border-color: var(--danger-text);
	}

	.item-input[aria-invalid='true']:focus {
		box-shadow: 0 0 0 1px var(--danger-text);
	}

	/* Under the inputs: from the label column to the end of the row, whichever columns are shown */
	.row-error {
		grid-column: -4 / -1;
		color: var(--danger-text);
		font-size: 0.75rem;
	}

	.item-input::placeholder {
		color: var(--placeholder-color);
	}

	.new-input {
		background-color: transparent;
	}

	.summary {
		display: flex;
		gap: 1rem;
		padding: 0.5rem 0;
		font-size: 0.875rem;
		color: var(--text-muted);
		margin-top: 0.5rem;
	}

	.summary-count {
		font-weight: 500;
	}

	.summary-default {
		color: var(--accent-color);
	}

	:global(.dark) .add-row {
		background-color: rgba(var(--ui-accent-rgbc), 0.02);
	}

	/* Responsive adjustments */
	@media (max-width: 480px) {
		.header-row,
		.item-row,
		.add-row {
			grid-template-columns: 1.5rem 1fr 1fr 2rem;
			gap: 0.25rem;
			padding: 0.375rem 0.5rem;
		}

		.no-selected .header-row,
		.no-selected .item-row,
		.no-selected .add-row {
			grid-template-columns: 1fr 1fr 2rem;
		}

		.reorderable .header-row,
		.reorderable .item-row,
		.reorderable .add-row {
			grid-template-columns: 1rem 1.5rem 1fr 1fr 2rem;
		}

		.reorderable.no-selected .header-row,
		.reorderable.no-selected .item-row,
		.reorderable.no-selected .add-row {
			grid-template-columns: 1rem 1fr 1fr 2rem;
		}

		.item-input {
			padding: 0.25rem 0.375rem;
			font-size: 0.8125rem;
		}
	}
</style>
