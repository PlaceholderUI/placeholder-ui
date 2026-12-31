<script lang="ts">
	import { flushSync, untrack, type Snippet } from 'svelte';
	import Textbox from '#lib/form/Textbox.svelte';
	import Checkbox from '#lib/form/Checkbox.svelte';
	import Icon from '#lib/icon/Icon.svelte';
	import Pagination from './Pagination.svelte';
	import ResizeHandle from '#lib/layout/ResizeHandle.svelte';
	import {
		iconArrowsSort,
		iconChevronDown,
		iconChevronRight,
		iconChevronUp,
		iconSearch
	} from '#lib/icon/index.js';
	import { navigateTo } from '#lib/util/NavigateTo.js';

	export interface Column<T = any> {
		key: string;
		label: string;
		sortable?: boolean;
		width?: string;
		align?: 'left' | 'center' | 'right';
		/** Snippet rendered as the cell content. Takes precedence over `render`. */
		cell?: Snippet<[{ value: any; row: T; index: number }]>;
		/** @deprecated Returns raw HTML injected via {@html} — unsafe for untrusted
		 * data and cannot render components. Use `cell` instead. */
		render?: (value: any, row: T) => any;
		/** With the table's `resizable`, whether this column gets a resize handle (default true) */
		resizable?: boolean;
		/** Narrowest a resize can make the column, in px (default 48) */
		minWidth?: number;
		/** Snippet rendered as the header content in place of `label`. `label` still names the
		 * column for assistive technology (sort button, resize handle). On a sortable column the
		 * header sits inside the sort button, so it must not contain interactive elements. */
		header?: Snippet<[Column<T>]>;
		/** With the table's `rowHref`, render this column's cell content inside the row's link (a
		 * real `<a href>`, so keyboard and screen reader users can open the row). Default: the first
		 * column. Pick a column whose text names the row (e.g. a name, not an id). The content sits
		 * inside the link, so it must not contain interactive elements. */
		rowLink?: boolean;
	}

	export interface ColumnGroup {
		/** Text shown in the group header cell; empty for a blank spacer cell */
		label: string;
		/** Number of data columns (from `columns`) the group spans */
		span: number;
		/** Horizontal alignment of the label (default center) */
		align?: 'left' | 'center' | 'right';
	}

	export interface TableProps<T = any> {
		/** Column definitions for the table */
		columns: Column<T>[];
		/** Data rows to display */
		rows: T[];
		/** Enable search/filter functionality */
		searchable?: boolean;
		/** Placeholder text for search input */
		searchPlaceholder?: string;
		/** Accessible name of the search input (default: `searchPlaceholder`, else "Search table") */
		searchLabel?: string;
		/** Search text the table starts with. Only used when `searchable` is set, and only read once:
		 * later changes are ignored. It does not call `onsearch` or reset `page`, so with
		 * `manualSearch` pass `rows` that already match it. */
		defaultSearch?: string;
		/** Additional CSS classes */
		class?: string;
		/** Enable alternating row colors */
		striped?: boolean;
		/** Disable rounded corners on table container */
		notRounded?: boolean;
		/** Enable hover effect on rows */
		hover?: boolean;
		/** Message shown when no data is available */
		emptyMessage?: string;
		/** Show loading state */
		loading?: boolean;
		/** Content to render below the table */
		children?: Snippet;
		/** Action buttons snippet, receives row data and index */
		buttons?: Snippet<[T, number]>;
		/** Callback when a row is clicked. Rows without a link (`rowHref`) are then also
		 * focusable and call it on Enter, for keyboard users. */
		onrowclick?: (row: T, index: number) => void;
		/** Returns a URL for a row. When provided, rows act as links: a plain click
		 * navigates client-side, while middle-click or ctrl/cmd/shift-click opens the
		 * URL in a new tab. Return a falsy value to make a row non-navigable. The cell of
		 * the column marked `rowLink` (default: the first column) renders a real link to
		 * the URL, so keyboard and screen reader users can reach and open the row. */
		rowHref?: (row: T, index: number) => string | undefined | null;
		/** Returns a short name for a row (e.g. the user's name). Used to name the row's
		 * controls for assistive technology: "Select {label}", "Expand {label}" and
		 * "Collapse {label}" instead of "Select row", "Expand row" and "Collapse row". */
		rowLabel?: (row: T, index: number) => string;
		/** Enable checkbox selection */
		selectable?: boolean;
		/** Field name used to uniquely identify rows (required when selectable is true) */
		rowKey?: string;
		/** Currently selected row objects (bindable) */
		selectedRows?: T[];
		/** Callback when selection changes */
		onselect?: (selectedRows: T[]) => void;
		/** Detail content rendered in a full-width row beneath an expanded row.
		 * Providing this enables row expansion: expandable rows toggle on row click
		 * or via their chevron button. Requires rowKey. */
		expandedContent?: Snippet<[T, number]>;
		/** Limits which rows can expand (e.g. only group rows). Default: all rows. */
		canExpand?: (row: T, index: number) => boolean;
		/** Keys (via rowKey) of currently expanded rows (bindable) */
		expandedKeys?: any[];
		/** Callback when a row is expanded or collapsed — trigger on-demand fetches here */
		onexpand?: (row: T, index: number, expanded: boolean) => void;
		/** Rows per page. Setting this enables built-in client-side pagination,
		 * applied after search filtering and sorting. */
		pageSize?: number;
		/** Current page number, 1-based (bindable) */
		page?: number;
		/** Callback when the current page changes */
		onpagechange?: (page: number) => void;
		/** Key of the column currently sorted by, or null for unsorted (bindable).
		 * Set it to render the sort indicator for a server-supplied sort order. */
		sortKey?: string | null;
		/** Current sort direction (bindable) */
		sortDirection?: 'asc' | 'desc';
		/** Callback when the user clicks a sortable header, after `sortKey` and
		 * `sortDirection` have been updated. Use it to request sorted data from a
		 * server. Paginated tables also reset to page 1 before this fires. */
		onsort?: (key: string, direction: 'asc' | 'desc') => void;
		/** Skip the built-in client-side sort and render `rows` in the order given.
		 * Use with `onsort` when the server returns pre-sorted rows. */
		manualSort?: boolean;
		/** Let the user resize columns by dragging a header cell's end edge (or with the arrow
		 * keys on its handle). The last column, or the actions column, takes the room left. */
		resizable?: boolean;
		/** Column widths in px by column key (bindable). Empty until the first resize, which fixes
		 * every column at the width it was drawn at, so a drag never moves the columns before it.
		 * Double-click a handle to restore its column; save and pass it back to keep a layout. */
		columnWidths?: Record<string, number>;
		/** Callback once a drag, key press or reset settles a column's width */
		oncolumnresize?: (key: string, width: number | null, widths: Record<string, number>) => void;
		/** Extra CSS class(es) for a row, e.g. to style group, total or warning rows differently.
		 * Return a falsy value for no extra class. Target it with `:global(.my-class)`. */
		rowClass?: (row: T, index: number) => string | undefined | null | false;
		/** Header groups rendered as a row above the column headers. Spans count data columns
		 * only; the expand, checkbox and actions columns get blank cells. Columns not covered by
		 * a group also get a blank cell. */
		columnGroups?: ColumnGroup[];
		/** Total number of rows on the server. Setting this switches pagination to server-side:
		 * `rows` is taken as the current page as-is (not sliced), the page count comes from
		 * `totalRows` and `pageSize`, and `onpagechange` is where to fetch the next page. */
		totalRows?: number;
		/** Callback when the search text changes. Use with `manualSearch` to search on a server. */
		onsearch?: (query: string) => void;
		/** Skip the built-in client-side search filter and render `rows` as given. Use with
		 * `onsearch` when the server filters the rows. */
		manualSearch?: boolean;
	}

	let {
		columns = [],
		rows = [],
		searchable = false,
		searchPlaceholder = 'Search...',
		searchLabel = undefined,
		defaultSearch = '',
		class: tableClass = '',
		striped = false,
		notRounded = false,
		hover = true,
		emptyMessage = 'No data available',
		loading = false,
		children,
		buttons,
		onrowclick,
		rowHref = undefined,
		rowLabel = undefined,
		selectable = false,
		rowKey = undefined,
		selectedRows = $bindable([]),
		onselect = undefined,
		expandedContent = undefined,
		canExpand = undefined,
		expandedKeys = $bindable([]),
		onexpand = undefined,
		pageSize = undefined,
		page = $bindable(1),
		onpagechange = undefined,
		sortKey = $bindable(null),
		sortDirection = $bindable('asc'),
		onsort = undefined,
		manualSort = false,
		resizable = false,
		columnWidths = $bindable({}),
		oncolumnresize = undefined,
		rowClass = undefined,
		columnGroups = undefined,
		totalRows = undefined,
		onsearch = undefined,
		manualSearch = false
	}: TableProps = $props();

	const DEFAULT_MIN_WIDTH = 48;

	const uid = $props.id();

	let headerCells: HTMLElement[] = $state([]);
	/** Widths the columns were drawn at before the first resize, which a reset restores. */
	let initialWidths = $state<Record<string, number>>({});
	/** True while the natural layout is drawn to be measured; it is never painted. */
	let measuring = $state(false);

	const resized = $derived(resizable && !measuring && Object.keys(columnWidths).length > 0);
	// The column that takes the room the others leave; the actions column when there is one.
	const fillerKey = $derived(buttons ? null : (columns[columns.length - 1]?.key ?? null));

	function canResize(column: Column): boolean {
		return resizable && column.resizable !== false && column.key !== fillerKey;
	}

	function drawnWidths(): Record<string, number> {
		const widths: Record<string, number> = {};
		columns.forEach((column, index) => {
			const cell = headerCells[index];
			if (column.key !== fillerKey && cell) {
				widths[column.key] = Math.round(cell.getBoundingClientRect().width);
			}
		});
		return widths;
	}

	/** The widths the columns take in the table's natural layout, drawn for a moment to measure. */
	function naturalWidths(): Record<string, number> {
		measuring = true;
		flushSync();
		const widths = drawnWidths();
		measuring = false;
		return widths;
	}

	function resizeColumn(key: string, width: number | null) {
		if (width === null) {
			// Widths restored from a save come without the natural ones a reset goes back to.
			if (resized && initialWidths[key] === undefined) initialWidths = naturalWidths();
			width = initialWidths[key] ?? null;
		}
		if (width === null) {
			columnWidths = {};
			initialWidths = {};
			return;
		}

		// Every other column keeps the width it's drawn at; one left to the layout would give way
		// to the drag and move the dragged edge away from the pointer.
		if (columns.some((c) => c.key !== fillerKey && columnWidths[c.key] === undefined)) {
			const drawn = drawnWidths();
			if (Object.keys(columnWidths).length === 0) initialWidths = drawn;
			columnWidths = { ...drawn, ...columnWidths };
		}

		const next = { ...columnWidths, [key]: width };
		const restored = Object.entries(next).every(([k, px]) => initialWidths[k] === px);
		columnWidths = restored ? {} : next;
		if (restored) initialWidths = {};
	}

	function headerWidth(column: Column): string {
		if (resized && column.key === fillerKey) return '';
		const px = resized ? columnWidths[column.key] : undefined;
		if (px) return `width: ${px}px`;
		return column.width ? `width: ${column.width}` : '';
	}

	const tableMinWidth = $derived.by(() => {
		if (!resized) return undefined;
		const px = columns.reduce(
			(sum, column) =>
				sum +
				(column.key === fillerKey
					? (column.minWidth ?? DEFAULT_MIN_WIDTH)
					: (columnWidths[column.key] ?? 0)),
			buttons ? DEFAULT_MIN_WIDTH : 0
		);
		const rem = (expandable ? 2.5 : 0) + (selectable && rowKey ? 2.5 : 0);
		return rem ? `calc(${px}px + ${rem}rem)` : `${px}px`;
	});

	let searchQuery = $state(untrack(() => defaultSearch));

	let _selectionWarned = false;
	$effect(() => {
		if (selectable && !rowKey && !_selectionWarned) {
			_selectionWarned = true;
			console.warn('Table: rowKey is required when selectable is true');
		}
	});

	let _expandWarned = false;
	$effect(() => {
		if (expandedContent && !rowKey && !_expandWarned) {
			_expandWarned = true;
			console.warn('Table: rowKey is required when expandedContent is provided');
		}
	});

	const expandable = $derived(!!expandedContent && !!rowKey);

	// Prune expandedKeys when rows changes to remove entries no longer present
	$effect(() => {
		if (!expandable || expandedKeys.length === 0) return;
		const validKeys = new Set(rows.map((r) => getValue(r, rowKey!)));
		const pruned = expandedKeys.filter((k) => validKeys.has(k));
		if (pruned.length !== expandedKeys.length) {
			expandedKeys = pruned;
		}
	});

	// Set of expanded row keys for O(1) lookup
	const expandedKeySet = $derived(new Set(expandedKeys));

	function isRowExpanded(row: any): boolean {
		if (!expandable) return false;
		return expandedKeySet.has(getValue(row, rowKey!));
	}

	function rowCanExpand(row: any, index: number): boolean {
		if (!expandable) return false;
		return canExpand ? canExpand(row, index) : true;
	}

	function toggleExpand(row: any, index: number) {
		if (!rowCanExpand(row, index)) return;

		const key = getValue(row, rowKey!);
		const expanded = !expandedKeySet.has(key);
		if (expanded) {
			expandedKeys = [...expandedKeys, key];
		} else {
			expandedKeys = expandedKeys.filter((k) => k !== key);
		}
		onexpand?.(row, index, expanded);
	}

	// Prune selectedRows when rows changes to remove entries no longer present
	$effect(() => {
		if (!selectable || !rowKey || selectedRows.length === 0) return;
		const validKeys = new Set(rows.map((r) => getValue(r, rowKey)));
		const pruned = selectedRows.filter((r) => validKeys.has(getValue(r, rowKey)));
		if (pruned.length !== selectedRows.length) {
			selectedRows = pruned;
			onselect?.(selectedRows);
		}
	});

	// Set of selected row keys for O(1) lookup
	const selectedKeys = $derived.by(() => {
		if (!selectable || !rowKey) return new Set<any>();
		return new Set(selectedRows.map((r) => getValue(r, rowKey)));
	});

	// Check if a row is selected
	function isRowSelected(row: any): boolean {
		if (!selectable || !rowKey) return false;
		return selectedKeys.has(getValue(row, rowKey));
	}

	// Toggle individual row selection
	function toggleRow(row: any) {
		if (!selectable || !rowKey) return;

		const key = getValue(row, rowKey);
		if (selectedKeys.has(key)) {
			// Deselect: remove from selectedRows
			selectedRows = selectedRows.filter((r) => getValue(r, rowKey) !== key);
		} else {
			// Select: add to selectedRows
			selectedRows = [...selectedRows, row];
		}
		onselect?.(selectedRows);
	}

	// Expansion wins on rows that can expand; selection stays available via the
	// checkbox and still handles non-expandable rows.
	function toggleRowState(row: any, index: number) {
		if (expandable && rowCanExpand(row, index)) toggleExpand(row, index);
		else if (selectable) toggleRow(row);
	}

	// Handle a row click. Middle-click and ctrl/cmd/shift-click are treated as
	// open-in-new-tab intent when a rowHref is provided.
	function handleRowClick(row: any, index: number, event: MouseEvent) {
		const href = rowHref?.(row, index);
		const newTabIntent = event.button === 1 || event.ctrlKey || event.metaKey || event.shiftKey;

		// Expansion/selection toggling only applies to a plain primary click without
		// nav intent.
		if (!href && event.button !== 1) toggleRowState(row, index);

		onrowclick?.(row, index);

		if (href) {
			event.preventDefault();
			if (newTabIntent) window.open(href, '_blank', 'noopener');
			else navigateTo(href).catch(console.error);
		}
	}

	// Enter on a focusable row (onrowclick without a link) acts like a plain click. Keys from
	// controls inside the row are theirs.
	function handleRowKeydown(row: any, index: number, event: KeyboardEvent) {
		if (event.target !== event.currentTarget || event.key !== 'Enter') return;
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		toggleRowState(row, index);
		onrowclick?.(row, index);
	}

	function rowName(row: any, index: number): string {
		return rowLabel?.(row, index) || 'row';
	}

	// Toggle all visible rows (the current page when paginated, else all filtered rows)
	function toggleAll() {
		if (!selectable || !rowKey) return;

		// Check if all visible rows are selected
		const allSelected =
			pagedRows.length > 0 && pagedRows.every((row) => selectedKeys.has(getValue(row, rowKey!)));

		if (allSelected) {
			// Deselect all visible rows
			const visibleKeys = new Set(pagedRows.map((r) => getValue(r, rowKey!)));
			selectedRows = selectedRows.filter((r) => !visibleKeys.has(getValue(r, rowKey!)));
		} else {
			// Select all visible rows (merge with existing selections elsewhere)
			const existingKeys = new Set(selectedRows.map((r) => getValue(r, rowKey!)));
			const newSelections = pagedRows.filter((r) => !existingKeys.has(getValue(r, rowKey!)));
			selectedRows = [...selectedRows, ...newSelections];
		}
		onselect?.(selectedRows);
	}

	// Derived states for select-all checkbox
	const isAllSelected = $derived.by(() => {
		if (!selectable || !rowKey || pagedRows.length === 0) return false;
		return pagedRows.every((row) => selectedKeys.has(getValue(row, rowKey)));
	});

	const isSomeSelected = $derived.by(() => {
		if (!selectable || !rowKey || pagedRows.length === 0) return false;
		const selectedCount = pagedRows.filter((row) => selectedKeys.has(getValue(row, rowKey))).length;
		return selectedCount > 0 && selectedCount < pagedRows.length;
	});

	function handleSort(column: Column) {
		if (!column.sortable) return;

		if (sortKey === column.key) {
			sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
		} else {
			sortKey = column.key;
			sortDirection = 'asc';
		}

		// A new sort order invalidates the current page position
		if (paginated && page !== 1) page = 1;

		onsort?.(column.key, sortDirection);
	}

	function getValue(row: any, key: string): any {
		const keys = key.split('.');
		let value = row;
		for (const k of keys) {
			value = value?.[k];
		}
		return value;
	}

	const filteredRows = $derived.by(() => {
		let filtered = [...rows];

		// Apply search filter
		if (searchable && searchQuery && !manualSearch) {
			filtered = filtered.filter((row) => {
				return columns.some((column) => {
					const value = getValue(row, column.key);
					if (value === null || value === undefined) return false;
					return String(value).toLowerCase().includes(searchQuery.toLowerCase());
				});
			});
		}

		// Apply sorting — skipped when the caller sorts the rows itself (e.g. server-side)
		if (sortKey && !manualSort) {
			filtered.sort((a, b) => {
				const aValue = getValue(a, sortKey!);
				const bValue = getValue(b, sortKey!);

				if (aValue === null || aValue === undefined) return 1;
				if (bValue === null || bValue === undefined) return -1;

				let comparison = 0;
				if (typeof aValue === 'number' && typeof bValue === 'number') {
					comparison = aValue - bValue;
				} else {
					comparison = String(aValue).localeCompare(String(bValue));
				}

				return sortDirection === 'asc' ? comparison : -comparison;
			});
		}

		return filtered;
	});

	// Pagination — applied after search filtering and sorting, or done by the server when
	// `totalRows` is given (then `rows` is already the current page)
	const paginated = $derived(!!pageSize && pageSize > 0);
	const serverPaged = $derived(paginated && totalRows !== undefined);
	const rowCount = $derived(serverPaged ? totalRows! : filteredRows.length);
	const totalPages = $derived(paginated ? Math.max(1, Math.ceil(rowCount / pageSize!)) : 1);

	// Clamp page when filtering or a rows update shrinks the page count
	$effect(() => {
		if (page > totalPages) page = totalPages;
		else if (page < 1) page = 1;
	});

	// A new search invalidates the current page position — jump back to the first page.
	// `defaultSearch` is the starting point, not a new search.
	let _lastQuery = untrack(() => searchQuery);
	$effect(() => {
		if (searchQuery !== _lastQuery) {
			_lastQuery = searchQuery;
			if (page !== 1) page = 1;
			onsearch?.(searchQuery);
		}
	});

	const pagedRows = $derived.by(() => {
		if (!paginated || serverPaged) return filteredRows;
		const start = (page - 1) * pageSize!;
		return filteredRows.slice(start, start + pageSize!);
	});

	const pageStart = $derived(paginated ? (page - 1) * pageSize! + 1 : 1);
	const pageEnd = $derived(
		paginated
			? Math.min(serverPaged ? pageStart - 1 + pagedRows.length : page * pageSize!, rowCount)
			: filteredRows.length
	);

	// The column whose cell holds a linked row's <a>: the one marked rowLink, else the first.
	const linkColumn = $derived(
		Math.max(
			0,
			columns.findIndex((c) => c.rowLink)
		)
	);

	// Announced politely when it changes: loading, and the result count after a search or page change
	const statusMessage = $derived.by(() => {
		if (loading) return 'Loading...';
		if (filteredRows.length === 0) return emptyMessage;
		if (paginated && totalPages > 1) return `Showing ${pageStart}–${pageEnd} of ${rowCount}`;
		return `${rowCount} ${rowCount === 1 ? 'row' : 'rows'}`;
	});

	function ariaSort(column: Column): 'ascending' | 'descending' | 'none' | undefined {
		if (!column.sortable) return undefined;
		if (sortKey !== column.key) return 'none';
		return sortDirection === 'asc' ? 'ascending' : 'descending';
	}

	const getSortIcon = (column: Column) => {
		if (!column.sortable) return '';
		if (sortKey !== column.key) return iconArrowsSort;
		return sortDirection === 'asc' ? iconChevronUp : iconChevronDown;
	};

	const tableClasses = $derived(
		`pui-table ${tableClass} ${striped ? 'striped' : ''} ${hover ? 'hover' : ''}`
	);

	const totalColumns = $derived(
		columns.length + (expandable ? 1 : 0) + (selectable && rowKey ? 1 : 0) + (buttons ? 1 : 0)
	);

	const leadingColumns = $derived((expandable ? 1 : 0) + (selectable && rowKey ? 1 : 0));

	/** Groups clipped to the data columns, with a blank cell for any columns left uncovered. */
	const groupCells = $derived.by(() => {
		if (!columnGroups?.length) return [];
		const cells: ColumnGroup[] = [];
		let used = 0;
		for (const group of columnGroups) {
			const span = Math.min(Math.max(0, Math.floor(group.span)), columns.length - used);
			if (span <= 0) continue;
			cells.push({ ...group, span });
			used += span;
		}
		if (used < columns.length) cells.push({ label: '', span: columns.length - used });
		return cells;
	});
</script>

{#snippet cellContent(column: Column, value: any, row: any, index: number)}
	{#if column.cell}
		{@render column.cell({ value, row, index })}
	{:else if column.render}
		{@html column.render(value, row)}
	{:else if typeof value === 'function'}
		{@render value()}
	{:else}
		{value ?? ''}
	{/if}
{/snippet}

<div class="table-container">
	{#if searchable}
		<div class="table-search">
			<Textbox
				placeholder={searchPlaceholder}
				bind:value={searchQuery}
				leftIconSvg={iconSearch}
				class="search-input"
				aria-label={searchLabel || searchPlaceholder || 'Search table'}
			/>
		</div>
	{/if}

	<div class="table-wrapper {notRounded ? '' : 'rounded'}">
		<table
			class={[tableClasses, { resized }]}
			style:min-width={tableMinWidth}
			aria-busy={loading ? 'true' : undefined}
		>
			<thead>
				{#if groupCells.length > 0}
					<tr class="group-row">
						{#if leadingColumns > 0}
							<td class="table-header group-header blank" colspan={leadingColumns}></td>
						{/if}
						{#each groupCells as group}
							{#if group.label}
								<th
									class="table-header group-header {group.align || 'center'}"
									colspan={group.span}
									scope="colgroup"
								>
									{group.label}
								</th>
							{:else}
								<td class="table-header group-header blank" colspan={group.span}></td>
							{/if}
						{/each}
						{#if buttons}
							<td class="table-header group-header blank"></td>
						{/if}
					</tr>
				{/if}
				<tr>
					{#if expandable}
						<th class="table-header expand-cell" style="width: 2.5rem" scope="col">
							<span class="sr-only">Expand</span>
						</th>
					{/if}
					{#if selectable && rowKey}
						<th class="table-header checkbox-cell" style="width: 2.5rem">
							<Checkbox
								controlled
								checked={isAllSelected}
								indeterminate={isSomeSelected}
								onchange={() => toggleAll()}
								ariaLabel="Select all rows"
							/>
						</th>
					{/if}
					{#each columns as column, index}
						<th
							bind:this={headerCells[index]}
							class={[
								`table-header ${column.sortable ? 'sortable' : ''} ${column.align || 'left'}`,
								{ resizable: canResize(column) }
							]}
							style={headerWidth(column)}
							scope="col"
							aria-sort={ariaSort(column)}
						>
							{#if column.sortable}
								<!-- The resize handle sits outside this button, so the click that ends a
								     drag never sorts the column. -->
								<button
									type="button"
									class="header-content sort-button"
									aria-label={column.header ? column.label : undefined}
									onclick={() => handleSort(column)}
								>
									<span class="header-label">
										{#if column.header}
											{@render column.header(column)}
										{:else}
											{column.label}
										{/if}
									</span>
									<span class="sort-icon" aria-hidden="true">
										<Icon svg={getSortIcon(column)} size="0.875rem" />
									</span>
								</button>
							{:else}
								<div class="header-content">
									<span class="header-label">
										{#if column.header}
											{@render column.header(column)}
										{:else}
											{column.label}
										{/if}
									</span>
								</div>
							{/if}
							{#if canResize(column)}
								<span class="column-resize">
									<ResizeHandle
										panel={headerCells[index]}
										size={columnWidths[column.key] ?? null}
										min={column.minWidth ?? DEFAULT_MIN_WIDTH}
										defaultSize={initialWidths[column.key] ?? null}
										thickness="0.5rem"
										ariaLabel={`${column.label} column width`}
										title="Drag to resize; double-click to reset"
										onresize={(width) => resizeColumn(column.key, width)}
										onresizeend={(width) =>
											oncolumnresize?.(
												column.key,
												width ?? columnWidths[column.key] ?? null,
												columnWidths
											)}
									/>
								</span>
							{/if}
						</th>
					{/each}
					{#if buttons}
						<th class="table-header center" scope="col">Actions</th>
					{/if}
				</tr>
			</thead>
			<tbody>
				{#if loading}
					<tr>
						<td colspan={totalColumns} class="loading-cell">
							<div class="loading-content">Loading...</div>
						</td>
					</tr>
				{:else if filteredRows.length === 0}
					<tr>
						<td colspan={totalColumns} class="empty-cell">
							<div class="empty-content">{emptyMessage}</div>
						</td>
					</tr>
				{:else}
					{#each pagedRows as row, index}
						{const expanded = $derived(isRowExpanded(row))}
						{const href = $derived(rowHref?.(row, index) || undefined)}
						{const keyboardRow = $derived(!!onrowclick && !href)}
						{const detailId = $derived(`${uid}-detail-${index}`)}
						<tr
							class={[
								(onrowclick || selectable || rowHref || (expandable && rowCanExpand(row, index))
									? 'clickable-row'
									: '') +
									(selectable && isRowSelected(row) ? ' selected' : '') +
									(expanded ? ' expanded' : '') +
									(rowClass?.(row, index) ? ` ${rowClass(row, index)}` : ''),
								{ 'row-even': index % 2 === 1 }
							]}
							tabindex={keyboardRow ? 0 : undefined}
							onkeydown={keyboardRow ? (e) => handleRowKeydown(row, index, e) : undefined}
							onclick={(e) => handleRowClick(row, index, e)}
							onmousedown={(e) => {
								// Suppress the default middle-button action (autoscroll) so auxclick fires.
								if (e.button === 1 && href) e.preventDefault();
							}}
							onauxclick={(e) => {
								if (e.button === 1) handleRowClick(row, index, e);
							}}
						>
							{#if expandable}
								<td
									class="table-cell expand-cell"
									onclick={(e) => e.stopPropagation()}
									onauxclick={(e) => e.stopPropagation()}
								>
									{#if rowCanExpand(row, index)}
										<button
											type="button"
											class={['expand-toggle', { expanded }]}
											aria-expanded={expanded}
											aria-controls={expanded ? detailId : undefined}
											aria-label={`${expanded ? 'Collapse' : 'Expand'} ${rowName(row, index)}`}
											onclick={() => toggleExpand(row, index)}
										>
											<Icon svg={iconChevronRight} size="1rem" />
										</button>
									{/if}
								</td>
							{/if}
							{#if selectable && rowKey}
								<td
									class="table-cell checkbox-cell"
									onclick={(e) => e.stopPropagation()}
									onauxclick={(e) => e.stopPropagation()}
								>
									<Checkbox
										controlled
										checked={isRowSelected(row)}
										onchange={() => toggleRow(row)}
										ariaLabel={`Select ${rowName(row, index)}`}
									/>
								</td>
							{/if}
							{#each columns as column, columnIndex}
								{const value = $derived(getValue(row, column.key))}
								<td class="table-cell {column.align || 'left'}">
									{#if href && columnIndex === linkColumn}
										<!-- A real link for keyboard and screen reader users. Its clicks bubble to the
										     row, which navigates (or opens a new tab) exactly as for any row click. -->
										<a class="row-link" {href}>
											{@render cellContent(column, value, row, index)}
										</a>
									{:else}
										{@render cellContent(column, value, row, index)}
									{/if}
								</td>
							{/each}
							{#if buttons}
								<!-- Keep action-button clicks from triggering row click / navigation / selection -->
								<td
									class="table-cell center actions-cell"
									onclick={(e) => e.stopPropagation()}
									onauxclick={(e) => e.stopPropagation()}
								>
									{@render buttons(row, index)}
								</td>
							{/if}
						</tr>
						{#if expanded && expandedContent}
							<tr class={['detail-row', { 'row-even': index % 2 === 1 }]} id={detailId}>
								<td class="detail-cell" colspan={totalColumns}>
									{@render expandedContent(row, index)}
								</td>
							</tr>
						{/if}
					{/each}
				{/if}
			</tbody>
		</table>
	</div>

	<div class="sr-only" role="status">{statusMessage}</div>

	{#if paginated && (!loading || serverPaged) && totalPages > 1}
		<div class="table-pagination">
			<span class="pagination-info">
				Showing {pageStart}–{pageEnd} of {rowCount}
			</span>
			<Pagination bind:selectedPage={page} {totalPages} onPageChange={(p) => onpagechange?.(p)} />
		</div>
	{/if}

	{@render children?.()}
</div>

<style>
	.table-container {
		width: 100%;
	}

	.table-search {
		margin-bottom: 1rem;
		max-width: 25rem;
	}

	.table-wrapper {
		width: 100%;
		overflow-x: auto;
		border: 1px solid var(--border-color);
		background-color: var(--paper-body-bg);
	}

	.table-wrapper.rounded {
		border-radius: var(--ui-radius-lg);
	}

	.pui-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.875rem;
	}

	.table-header {
		padding: 0.5rem;
		text-align: left;
		font-weight: 600;
		color: var(--text-color);
		background-color: var(--bg-color);
		border-bottom: 2px solid var(--border-color);
		user-select: none;
		white-space: nowrap;
	}

	.table-header.sortable {
		cursor: pointer;
		transition: background-color 0.2s;
	}

	/* The sort control fills its cell and looks like the plain header text. */
	.sort-button {
		width: 100%;
		padding: 0;
		margin: 0;
		border: none;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: inherit;
		cursor: pointer;
		border-radius: var(--ui-radius-sm);
	}

	.sort-button:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: 2px;
	}

	.table-header.center .header-label {
		flex: 1;
		text-align: center;
	}

	.table-header.right .header-label {
		flex: 1;
		text-align: right;
	}

	.pui-table.resized .header-label {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.group-row .group-header {
		border-bottom: 1px solid var(--border-color);
	}

	.group-row .group-header:not(.blank) + .group-header,
	.group-row .group-header + .group-header:not(.blank) {
		border-left: 1px solid var(--border-color);
	}

	.table-header.sortable:hover {
		background-color: var(--hover-bg);
	}

	.table-header.center {
		text-align: center;
	}

	.table-header.right {
		text-align: right;
	}

	/* Resized columns hold their widths, so long content wraps or clips rather than widening them. */
	.pui-table.resized {
		table-layout: fixed;
	}

	.pui-table.resized .table-header {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.pui-table.resized .table-cell {
		overflow-wrap: anywhere;
	}

	.table-header.resizable {
		position: relative;
	}

	/* Over the cell's end padding, so it never covers the label or sort icon. */
	.column-resize {
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		display: flex;
	}

	/* A header row is shorter than the panels ResizeHandle is made for: the grip is a hairline,
	   hidden until the header is hovered; the handle's own hover, focus and drag colour it. */
	.column-resize :global(.grip) {
		position: static;
		width: 2px;
		height: 1rem;
		opacity: 0;
		transition:
			opacity 0.15s ease,
			background-color 0.15s ease;
	}

	thead:hover .column-resize :global(.grip),
	.column-resize :global(.pui-resize-handle:focus-visible .grip),
	.column-resize :global(.pui-resize-handle.dragging .grip) {
		opacity: 1;
	}

	.header-content {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		justify-content: space-between;
	}

	.sort-icon {
		display: inline-flex;
		align-items: center;
		opacity: 0.5;
		transition: opacity 0.2s;
	}

	.table-header.sortable:hover .sort-icon {
		opacity: 1;
	}

	.table-cell {
		padding: 0.5rem;
		text-align: left;
		color: var(--text-color);
		border-bottom: 1px solid var(--border-color);
	}

	.table-cell.center {
		text-align: center;
	}

	.table-cell.right {
		text-align: right;
	}

	.checkbox-cell {
		width: 2.5rem;
		text-align: center;
		padding: 0.25rem;
	}

	.checkbox-cell :global(.checkbox-container) {
		display: inline-flex;
		justify-content: center;
	}

	.checkbox-cell :global(input) {
		margin: 2px;
	}

	.expand-cell {
		width: 2.5rem;
		text-align: center;
		padding: 0.25rem;
	}

	.expand-toggle {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.5rem;
		height: 1.5rem;
		padding: 0;
		border: none;
		background: transparent;
		color: var(--text-color);
		cursor: pointer;
		border-radius: var(--ui-radius-sm);
		transition:
			transform 0.15s ease,
			background-color 0.2s;
	}

	.expand-toggle:hover {
		background-color: var(--hover-bg);
	}

	.expand-toggle.expanded {
		transform: rotate(90deg);
	}

	/* An expanded row and its detail row read as one unit: the parent's border
	 * moves to the bottom of the detail row. */
	tbody tr.expanded td {
		border-bottom: none;
	}

	.detail-cell {
		padding: 0.5rem;
		color: var(--text-color);
		border-bottom: 1px solid var(--border-color);
	}

	.pui-table.striped tbody tr.row-even {
		background-color: var(--stripe-bg);
	}

	.pui-table.hover tbody tr:not(.detail-row):hover {
		background-color: var(--hover-bg);
		transition: background-color 0.2s;
	}

	.pui-table tbody tr.selected,
	.pui-table.striped tbody tr.selected.row-even {
		background-color: rgba(var(--ui-tertiary-rgbc), 0.15);
	}
	.pui-table tbody tr.selected:hover,
	.pui-table.hover tbody tr.selected:hover {
		background-color: rgba(var(--ui-tertiary-rgbc), 0.22);
	}
	:global(.dark) .pui-table tbody tr.selected,
	:global(.dark) .pui-table.striped tbody tr.selected.row-even {
		background-color: rgba(var(--ui-tertiary-rgbc), 0.12);
	}
	:global(.dark) .pui-table tbody tr.selected:hover,
	:global(.dark) .pui-table.hover tbody tr.selected:hover {
		background-color: rgba(var(--ui-tertiary-rgbc), 0.16);
	}

	.clickable-row {
		cursor: pointer;
	}

	/* Focusable rows (onrowclick without a link) */
	.pui-table tbody tr[tabindex]:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: -2px;
	}

	/* A linked row's link reads as the plain cell text; the row shows the hover. */
	.row-link,
	.row-link:hover {
		color: inherit;
		text-decoration: none;
	}

	.row-link:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: 2px;
		border-radius: var(--ui-radius-sm);
	}

	.clickable-row:hover {
		background-color: var(--hover-bg);
		transition: background-color 0.2s;
	}

	tbody tr:last-child td {
		border-bottom: none;
	}

	.empty-cell,
	.loading-cell {
		padding: 2rem;
		text-align: center;
		color: var(--text-muted);
		border-bottom: none;
	}

	.empty-content,
	.loading-content {
		font-style: italic;
	}

	.table-pagination {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
		margin-top: 1rem;
	}

	.pagination-info {
		color: var(--text-muted);
		font-size: 0.875rem;
	}

	:global(:where(:root)) {
		--stripe-bg: rgba(0, 0, 0, 0.02);
		--hover-bg: rgba(0, 0, 0, 0.04);
		--text-muted: #6b7280;
	}

	:global(:where(.dark)) {
		--stripe-bg: rgba(255, 255, 255, 0.02);
		--hover-bg: rgba(255, 255, 255, 0.04);
		--text-muted: #9ca3af;
	}

	:global(.pui-table .sort-icon svg) {
		width: 0.875rem;
		height: 0.875rem;
	}

	@media (max-width: 640px) {
		.table-header,
		.table-cell {
			padding: 0.5rem 0.75rem;
		}

		.pui-table {
			font-size: 0.75rem;
		}
	}

	:global(.paper-body.p-0) > .table-wrapper {
		border-top-left-radius: 0;
		border-top-right-radius: 0;
		border: 0;
	}
</style>
