<script module lang="ts">
	export interface StringArrayBuilderProps {
		/** Label text displayed above the builder */
		label?: string;
		/** Array of string values (bindable) */
		items?: string[];
		/** Placeholder for value input field */
		placeholder?: string;
		/** Hide the drag handles and disable reordering */
		disableReorder?: boolean;
		/** Additional CSS classes */
		class?: string;
		/** Callback when items change */
		onchange?: (items: string[]) => void;
	}
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import ActionIcon from '#lib/ui/ActionIcon.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/icon/Icon.svelte';
	import Sortable from '#lib/ui/Sortable.svelte';
	import { iconGripVertical, iconPlus, iconTrash } from '#lib/icon/index.js';
	import FormGroup from './FormGroup.svelte';

	let {
		label = '',
		items = $bindable([]),
		placeholder = 'Value',
		disableReorder = false,
		class: classes = '',
		onchange
	}: StringArrayBuilderProps = $props();

	let newValue = $state('');
	let valueInputEl: HTMLInputElement | undefined = $state(undefined);
	let handleEls: HTMLElement[] = $state([]);

	// Rows give each item a stable key, so inputs keep focus while editing and rows can animate
	// when reordered. Items are plain strings that change on every keystroke, so they can't be keys.
	interface Row {
		id: number;
		value: string;
	}

	let nextId = 0;
	let rows: Row[] = $state(untrack(() => toRows(items, [])));

	function toRows(values: string[], previous: Row[]): Row[] {
		return values.map((value, i) => ({ id: previous[i]?.id ?? nextId++, value }));
	}

	// Pick up changes made to `items` from outside (ids are kept by position)
	$effect.pre(() => {
		const current = items;
		untrack(() => {
			if (rows.length === current.length && rows.every((row, i) => row.value === current[i])) {
				return;
			}
			rows = toRows(current, rows);
		});
	});

	function commit(next: Row[]) {
		rows = next;
		items = next.map((row) => row.value);
		notifyChange();
	}

	function valueExists(value: string, excludeIndex: number | undefined = undefined): boolean {
		return items.some((item, i) => item === value && i !== excludeIndex);
	}

	let isDuplicateNewValue = $derived(newValue.trim() !== '' && valueExists(newValue.trim()));

	function addItem() {
		const trimmed = newValue.trim();
		if (!trimmed) return;
		if (isDuplicateNewValue) return;

		commit([...rows, { id: nextId++, value: trimmed }]);
		newValue = '';

		valueInputEl?.focus();
	}

	function removeItem(index: number) {
		commit(rows.filter((_, i) => i !== index));
	}

	function updateItem(index: number, newVal: string) {
		if (valueExists(newVal, index)) return;

		commit(rows.map((row, i) => (i === index ? { ...row, value: newVal } : row)));
	}

	async function moveItem(from: number, to: number) {
		if (to < 0 || to >= rows.length) return;
		const next = rows.slice();
		const [moved] = next.splice(from, 1);
		next.splice(to, 0, moved);
		commit(next);

		// The keyed row is moved in the DOM, which drops focus: put it back on the handle
		await tick();
		handleEls[to]?.focus();
	}

	function handleGripKeyDown(e: KeyboardEvent, index: number) {
		if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
			e.preventDefault();
			moveItem(index, e.key === 'ArrowUp' ? index - 1 : index + 1);
		}
	}

	function notifyChange() {
		onchange?.(items);
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			e.preventDefault();
			addItem();
		}
	}
</script>

<div class="string-array-builder {classes}" class:reorderable={!disableReorder}>
	{#if label}
		<FormGroup {label}>
			<div></div>
		</FormGroup>
	{/if}

	<div class="builder-content">
		<!-- Existing items -->
		<Sortable
			bind:items={rows}
			getKey={(row) => row.id}
			handle=".drag-handle"
			disabled={disableReorder}
			class="item-list"
			onChange={commit}
		>
			{#snippet children(row, index)}
				<div class="item-row">
					{#if !disableReorder}
						<span
							bind:this={handleEls[index]}
							class="drag-handle"
							role="button"
							tabindex="0"
							aria-label="Reorder {row.value || 'item'}. Use the arrow keys to move it."
							title="Drag to reorder"
							onkeydown={(e) => handleGripKeyDown(e, index)}
						>
							<Icon svg={iconGripVertical} size="1rem" />
						</span>
					{/if}
					<div class="col-value">
						<input
							type="text"
							class="item-input"
							value={row.value}
							oninput={(e) => updateItem(index, e.currentTarget.value)}
							{placeholder}
						/>
					</div>
					<div class="col-actions">
						<ActionIcon
							variant="danger-subtle"
							svg={iconTrash}
							size="1rem"
							onclick={() => removeItem(index)}
							tooltip="Remove item"
						/>
					</div>
				</div>
			{/snippet}
		</Sortable>

		<!-- Add new item row -->
		<div class="add-row">
			{#if !disableReorder}
				<span class="drag-handle-spacer"></span>
			{/if}
			<div class="col-value">
				<input
					bind:this={valueInputEl}
					type="text"
					class="item-input new-input"
					class:error={isDuplicateNewValue}
					value={newValue}
					oninput={(e) => (newValue = e.currentTarget.value)}
					{placeholder}
					onkeydown={handleKeyDown}
				/>
			</div>
			<div class="col-actions">
				<ActionIcon
					variant="auto-subtle"
					svg={iconPlus}
					size="1rem"
					onclick={addItem}
					disabled={!newValue.trim() || isDuplicateNewValue}
					tooltip="Add item"
				/>
			</div>
		</div>

		{#if isDuplicateNewValue}
			<div class="error-message">
				Value "{newValue}" already exists
			</div>
		{/if}

		<!-- Quick add button for mobile/convenience -->
		{#if newValue.trim() && !isDuplicateNewValue}
			<div class="quick-add">
				<Button variant="auto-subtle" onclick={addItem}>
					Add "{newValue}"
				</Button>
			</div>
		{/if}
	</div>

	<!-- Summary -->
	{#if items.length > 0}
		<div class="summary">
			<span class="summary-count">{items.length} item{items.length !== 1 ? 's' : ''}</span>
		</div>
	{/if}
</div>

<style>
	.string-array-builder {
		width: 100%;
	}

	.item-row,
	.add-row {
		display: grid;
		grid-template-columns: 1fr 2.5rem;
		gap: 0.5rem;
		padding: 0.25rem 0;
		align-items: center;
	}

	.reorderable .item-row,
	.reorderable .add-row {
		grid-template-columns: 1.25rem 1fr 2.5rem;
	}

	/* Rows carry their own vertical padding */
	.string-array-builder :global(.item-list) {
		gap: 0;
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
		transition: border-color 0.15s;
	}

	.item-input:focus {
		outline: none;
		border-color: var(--accent-color);
	}

	.item-input::placeholder {
		color: var(--placeholder-color);
	}

	.new-input {
		background-color: transparent;
	}

	.item-input.error {
		border-color: var(--danger-text);
	}

	.item-input.error:focus {
		border-color: var(--danger-text);
	}

	.error-message {
		padding: 0.375rem 0;
		font-size: 0.75rem;
		color: var(--danger-text);
	}

	.quick-add {
		padding: 0.5rem 0;
		display: flex;
		justify-content: flex-end;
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

	@media (max-width: 480px) {
		.item-row,
		.add-row {
			grid-template-columns: 1fr 2rem;
			gap: 0.25rem;
		}

		.reorderable .item-row,
		.reorderable .add-row {
			grid-template-columns: 1rem 1fr 2rem;
		}

		.item-input {
			padding: 0.25rem 0.375rem;
			font-size: 0.8125rem;
		}
	}
</style>
