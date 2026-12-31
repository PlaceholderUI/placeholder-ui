<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import Icon from '#lib/icon/Icon.svelte';
	import Checkbox from '#lib/form/Checkbox.svelte';
	import { iconChevronRight, iconFolder, iconFile } from '#lib/icon/index.js';
	import { draggable, droppable, type DragContext } from '#lib/util/DragDrop.js';
	import type {
		FileTreeCheckState,
		FileTreeIcons,
		FileTreeNode,
		FileTreeNodeIcon
	} from './FileTreeNode.js';
	import type { Snippet } from 'svelte';
	import { fly } from 'svelte/transition';
	import Self from './FileTreeItem.svelte';

	export type DropZone = 'before' | 'inside' | 'after' | null;

	interface Props {
		node: FileTreeNode;
		depth: number;
		dragType: string;
		selectedId?: string;
		/** When true, the row shows a checkbox */
		selectable?: boolean;
		/** Checkbox state of every node in the tree, by id */
		checkStates?: Map<string, FileTreeCheckState>;
		/** Called when this row's checkbox is clicked */
		onCheck?: (node: FileTreeNode) => void;
		/** When false, the row cannot be dragged and won't accept drops */
		isDraggable?: boolean;
		/** Called when this row is clicked (selection) */
		onSelect?: (node: FileTreeNode) => void;
		/** Called when this row is double-clicked */
		onDoubleClick?: (node: FileTreeNode) => void;
		/** Called when the user wants to expand/collapse a folder */
		onToggle?: (node: FileTreeNode) => void;
		/** Called when a drag drops onto/around this row. Position 'inside' is only valid for folders. */
		onMove?: (sourceId: string, targetId: string, position: 'before' | 'inside' | 'after') => void;
		/** Called when this row is right-clicked */
		onContextMenu?: (node: FileTreeNode, event: MouseEvent) => void;
		/** Optional snippet to customize node label area */
		nodeContent?: Snippet<[FileTreeNode]>;
		/** Optional snippet rendering a trailing action bar for the row */
		nodeActions?: Snippet<[FileTreeNode]>;
		/** When the action bar appears */
		nodeActionsTrigger?: 'selected' | 'hover' | 'always';
		/** Where the action bar sits: pinned to the row end, or beside the label */
		nodeActionsPlacement?: 'end' | 'beside';
		/** When false, folders can't be collapsed and always render expanded */
		collapsible?: boolean;
		/** When true, the label gets a title attribute (native tooltip) with the node name */
		showTitles?: boolean;
		/** When false, the row shows no file/folder icon */
		showIcons?: boolean;
		/** Tree-wide icon overrides */
		icons?: FileTreeIcons;
		/** Per-node icon resolver; falls back to `icons` when it returns undefined */
		nodeIcon?: FileTreeNodeIcon;
		/** True while any row in the tree is being dragged */
		dragging?: boolean;
		/** Notifies the tree when this row starts/ends dragging */
		onDragState?: (dragging: boolean) => void;
		/** 1-based position of this row among its siblings (`aria-posinset`) */
		posinset?: number;
		/** Number of siblings including this row (`aria-setsize`) */
		setsize?: number;
		/** Id of the node cut with Ctrl+X and waiting to be pasted; that row is dimmed */
		cutId?: string;
		/** Id of an element describing the row, e.g. keyboard move instructions (`aria-describedby`) */
		describedby?: string;
	}

	let {
		node,
		depth,
		dragType,
		selectedId,
		selectable = false,
		checkStates,
		onCheck,
		isDraggable = true,
		onSelect,
		onDoubleClick,
		onToggle,
		onMove,
		onContextMenu,
		nodeContent,
		nodeActions,
		nodeActionsTrigger = 'selected',
		nodeActionsPlacement = 'end',
		collapsible = true,
		showTitles = false,
		showIcons = true,
		icons,
		nodeIcon,
		dragging = false,
		onDragState,
		posinset,
		setsize,
		cutId,
		describedby
	}: Props = $props();

	let dropZone = $state<DropZone>(null);
	let hovered = $state(false);
	/**
	 * Keyboard focus is on the row or its actions: shows a `'hover'` action bar for keyboard
	 * users. Focus from a mouse click doesn't count, and a click clears it, so for mouse users
	 * the bar still hides on mouseleave. A key press inside the row turns it back on.
	 */
	let focusWithin = $state(false);

	function isKeyboardFocus(target: EventTarget | null): boolean {
		if (!(target instanceof Element)) return false;
		try {
			return target.matches(':focus-visible');
		} catch {
			// Browsers without :focus-visible: keep the bar for any focus
			return true;
		}
	}
	let checkEl = $state<HTMLElement>();
	let hoverExpandTimer: ReturnType<typeof setTimeout> | null = null;

	const showActions = $derived(
		!!nodeActions &&
			!dragging &&
			(nodeActionsTrigger === 'always' ||
				(nodeActionsTrigger === 'selected' && selectedId === node.id) ||
				(nodeActionsTrigger === 'hover' && (hovered || focusWithin)))
	);

	// The tree is a single Tab stop and Space on a row toggles its checkbox, so the checkbox
	// itself stays out of the Tab order. It is still clickable and read by screen readers.
	$effect(() => {
		checkEl?.querySelector('input')?.setAttribute('tabindex', '-1');
	});

	const checkState = $derived(checkStates?.get(node.id) ?? 'unchecked');

	const isFolder = $derived(node.type === 'folder');
	const hasChildren = $derived(isFolder && (node.children?.length ?? 0) > 0);
	const expanded = $derived(!collapsible || !!node.expanded);
	/** Only folders with children get a working chevron; empty folders keep the space for alignment */
	const canToggle = $derived(hasChildren && collapsible);

	const rowIcon = $derived(
		node.icon ??
			nodeIcon?.(node, expanded) ??
			(isFolder
				? ((expanded && hasChildren ? icons?.folderOpen : undefined) ?? icons?.folder ?? iconFolder)
				: (icons?.file ?? iconFile))
	);

	interface TreePayload {
		sourceId: string;
	}

	function computeZone(e: DragEvent, el: HTMLElement): DropZone {
		const rect = el.getBoundingClientRect();
		const y = e.clientY - rect.top;
		const h = rect.height;
		if (!isFolder) {
			return y < h / 2 ? 'before' : 'after';
		}
		// Folders have three zones: top quarter, middle (into), bottom quarter
		if (y < h * 0.25) return 'before';
		if (y > h * 0.75) return 'after';
		return 'inside';
	}

	function clearHoverExpand() {
		if (hoverExpandTimer) {
			clearTimeout(hoverExpandTimer);
			hoverExpandTimer = null;
		}
	}

	function scheduleHoverExpand() {
		if (!isFolder || expanded) return;
		clearHoverExpand();
		hoverExpandTimer = setTimeout(() => {
			onToggle?.(node);
			hoverExpandTimer = null;
		}, 600);
	}
</script>

<div class="ft-node-wrap" style="--depth: {depth}">
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class={[
			'ft-row-wrap',
			{
				selected: selectedId === node.id,
				'actions-beside': nodeActionsPlacement === 'beside',
				cut: cutId === node.id
			}
		]}
		onmouseenter={() => (hovered = true)}
		onmouseleave={() => (hovered = false)}
		onfocusin={(e) => (focusWithin = isKeyboardFocus(e.target))}
		onpointerdown={() => (focusWithin = false)}
		onkeydown={(e) => {
			// Runs after the tree's own key handling, which may already have moved focus away
			const wrap = e.currentTarget;
			focusWithin = wrap.contains(document.activeElement);
		}}
		onfocusout={(e) => {
			const next = e.relatedTarget;
			if (!(next instanceof Node && e.currentTarget.contains(next))) focusWithin = false;
		}}
	>
		<!-- The tree (FileTree) owns tabindex (roving) and the keyboard handling of its rows.
			 aria-selected is always explicit: without it, Chrome reports the focused row as selected. -->
		<button
			type="button"
			class={[
				'ft-row',
				{
					'drop-before': dropZone === 'before',
					'drop-after': dropZone === 'after',
					'drop-inside': dropZone === 'inside'
				}
			]}
			role="treeitem"
			data-ft-id={node.id}
			aria-level={depth + 1}
			aria-posinset={posinset}
			aria-setsize={setsize}
			aria-expanded={hasChildren ? expanded : undefined}
			aria-selected={selectedId === node.id}
			aria-checked={selectable
				? checkState === 'indeterminate'
					? 'mixed'
					: checkState === 'checked'
				: undefined}
			aria-describedby={describedby || undefined}
			onclick={() => {
				onSelect?.(node);
				// Expand on row click, but never collapse — collapse with the chevron or Left Arrow.
				if (isFolder && collapsible && !expanded) onToggle?.(node);
			}}
			ondblclick={() => onDoubleClick?.(node)}
			oncontextmenu={(e) => onContextMenu?.(node, e)}
			{@attach fromAction(draggable, () => ({
				payload: { sourceId: node.id } satisfies TreePayload,
				type: dragType,
				source: node.id,
				disabled: !isDraggable,
				onDragStart: () => onDragState?.(true),
				onDragEnd: () => {
					dropZone = null;
					clearHoverExpand();
					onDragState?.(false);
				}
			}))}
			{@attach fromAction(droppable<TreePayload>, () => ({
				accepts: dragType,
				disabled: !isDraggable,
				canDrop: (ctx: DragContext<TreePayload>) => ctx.payload.sourceId !== node.id,
				onDragOver: (_, e) => {
					const zone = computeZone(e, e.currentTarget as HTMLElement);
					if (zone !== dropZone) {
						dropZone = zone;
						if (zone === 'inside') scheduleHoverExpand();
						else clearHoverExpand();
					}
				},
				onDragLeave: () => {
					dropZone = null;
					clearHoverExpand();
				},
				onDrop: (ctx: DragContext<TreePayload>) => {
					const zone = dropZone;
					dropZone = null;
					clearHoverExpand();
					if (!zone) return;
					onMove?.(ctx.payload.sourceId, node.id, zone);
				}
			}))}
		>
			<span class="ft-indent">
				{#each Array(depth) as _, i (i)}
					<span class="ft-indent-line"></span>
				{/each}
			</span>
			<!-- Mouse shortcut only: the keyboard expands and collapses with Right and Left Arrow -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<span
				class={['ft-chevron', { invisible: !canToggle, open: expanded }]}
				aria-hidden="true"
				onclick={(e) => {
					if (!canToggle) return;
					e.stopPropagation();
					onToggle?.(node);
				}}
				ondblclick={(e) => {
					if (canToggle) e.stopPropagation();
				}}
			>
				<Icon svg={icons?.chevron ?? iconChevronRight} size="0.875rem" />
			</span>
			{#if selectable}
				<!-- Reserves room for the checkbox, which sits over it outside the button -->
				<span class="ft-check-slot"></span>
			{/if}
			{#if showIcons}
				<span class="ft-icon">
					<Icon svg={rowIcon} size="1rem" />
				</span>
			{/if}
			{#if nodeContent}
				{@render nodeContent(node)}
			{:else}
				<span class="ft-label" title={showTitles ? node.name : undefined}>{node.name}</span>
			{/if}
		</button>

		{#if selectable}
			<!-- A sibling of the row button, since a checkbox can't be nested inside one -->
			<span class={['ft-check', { dragging }]} bind:this={checkEl}>
				<Checkbox
					controlled
					checked={checkState === 'checked'}
					indeterminate={checkState === 'indeterminate'}
					onchange={() => onCheck?.(node)}
					ariaLabel="Select {node.name}"
				/>
			</span>
		{/if}

		{#if showActions}
			<div class="ft-actions" transition:fly={{ x: 6, duration: 180 }}>
				{@render nodeActions?.(node)}
			</div>
		{/if}
	</div>

	{#if isFolder && expanded && node.children}
		<div class="ft-children" role="group">
			{#each node.children as child, i (child.id)}
				<Self
					node={child}
					depth={depth + 1}
					{dragType}
					{selectedId}
					{selectable}
					{checkStates}
					{onCheck}
					{isDraggable}
					{onSelect}
					{onDoubleClick}
					{onToggle}
					{onMove}
					{onContextMenu}
					{nodeContent}
					{nodeActions}
					{nodeActionsTrigger}
					{nodeActionsPlacement}
					{collapsible}
					{showTitles}
					{showIcons}
					{icons}
					{nodeIcon}
					{dragging}
					{onDragState}
					posinset={i + 1}
					setsize={node.children.length}
					{cutId}
					{describedby}
				/>
			{/each}
		</div>
	{/if}
</div>

<style>
	.ft-node-wrap {
		display: contents;
	}

	.ft-row-wrap {
		/* Row geometry, shared by the row button and the checkbox overlay that lines up with it */
		--ft-indent-step: var(--filetree-indent, 1.25rem);
		--ft-row-pad-x: 0.5rem;
		--ft-row-gap: 0.25rem;
		--ft-chevron-size: 1rem;
		/* The Checkbox's box: 1rem plus its 2px border on each side */
		--ft-check-size: calc(1rem + 4px);
		position: relative;
		display: flex;
		align-items: center;
		border-left: 3px solid transparent;
		border-radius: 0 0.1875rem 0.1875rem 0;
		transition: background-color 0.15s ease;
	}

	.ft-row-wrap:hover {
		background-color: rgba(var(--ui-primary-rgbc), 0.08);
	}

	:global(.dark) .ft-row-wrap:hover {
		background-color: rgba(var(--ui-primary-rgbc), 0.2);
	}

	.ft-row-wrap.selected {
		background-color: rgba(var(--ui-accent-rgbc), 0.2);
		border-left-color: var(--ui-accent);
	}

	:global(.dark) .ft-row-wrap.selected {
		background-color: rgba(var(--ui-primary-rgbc), 0.3);
		border-left-color: var(--ui-primary);
	}

	.ft-row {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--ft-row-gap);
		flex: 1 1 auto;
		min-width: 0;
		padding: 0.375rem var(--ft-row-pad-x);
		background: none;
		border: 0;
		color: var(--text-color);
		font-weight: 500;
		text-align: left;
		cursor: pointer;
		user-select: none;
		transition: color 0.15s ease;
	}

	.ft-row:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: -2px;
	}

	/* Cut with Ctrl+X, waiting for Ctrl+V */
	.ft-row-wrap.cut .ft-row {
		opacity: 0.55;
	}

	/* 'beside' placement: the row shrinks to its content so the actions sit
	   immediately after the label instead of at the far right of the row. */
	.ft-row-wrap.actions-beside .ft-row {
		flex: 0 1 auto;
	}

	.ft-row-wrap.actions-beside .ft-label {
		flex: 0 1 auto;
	}

	.ft-actions {
		display: flex;
		align-items: center;
		flex-shrink: 0;
		gap: 0.125rem;
		padding-right: 0.5rem;
		padding-left: 0.25rem;
	}

	/* One indent step per level. The default (chevron width + row gap) puts each
	   guide line directly under the parent folder's chevron. */
	.ft-indent {
		display: flex;
		flex-shrink: 0;
		align-self: stretch;
		/* Extend through the row's vertical padding so guides join up between rows */
		margin-block: -0.375rem;
	}

	.ft-indent-line {
		position: relative;
		width: var(--ft-indent-step);
	}

	.ft-indent-line::before {
		content: '';
		position: absolute;
		inset-block: 0;
		/* Centre of the ancestor's chevron: row gap + half the chevron width */
		left: calc(var(--ft-row-gap) + var(--ft-chevron-size) / 2);
		border-left: 1px solid var(--border-color);
	}

	.ft-chevron {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--ft-chevron-size);
		flex-shrink: 0;
		cursor: pointer;
		border-radius: 0.1875rem;
		transition: transform 0.12s ease;
	}

	.ft-chevron:not(.invisible):hover {
		background-color: rgba(var(--ui-primary-rgbc), 0.15);
	}

	.ft-chevron.open {
		transform: rotate(90deg);
	}

	.ft-chevron.invisible {
		visibility: hidden;
	}

	.ft-check-slot {
		width: var(--ft-check-size);
		flex-shrink: 0;
	}

	/* Sits over .ft-check-slot: past the row padding, the indent and the chevron, each
	   followed by the row gap (the empty indent span at depth 0 still takes a gap). */
	.ft-check {
		position: absolute;
		inset-block: 0;
		left: calc(
			var(--ft-row-pad-x) + var(--depth) * var(--ft-indent-step) + var(--ft-chevron-size) + 2 *
				var(--ft-row-gap)
		);
		display: flex;
		align-items: center;
	}

	/* Let drags pass through to the row button underneath, which handles the drop. */
	.ft-check.dragging {
		pointer-events: none;
	}

	.ft-check :global(.checkbox-container) {
		display: flex;
	}

	.ft-check :global(input) {
		margin: 0;
	}

	.ft-icon {
		display: inline-flex;
		flex-shrink: 0;
		color: var(--ui-primary-text-color);
	}

	:global(.dark) .ft-icon {
		color: var(--ui-accent);
	}

	.ft-label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.ft-row.drop-before::before,
	.ft-row.drop-after::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		height: 2px;
		background: var(--ui-tertiary);
		pointer-events: none;
	}

	.ft-row.drop-before::before {
		top: -1px;
	}

	.ft-row.drop-after::after {
		bottom: -1px;
	}

	.ft-row.drop-inside {
		outline: 2px dashed var(--ui-tertiary);
		outline-offset: -2px;
	}

	.ft-children {
		display: flex;
		flex-direction: column;
	}
</style>
