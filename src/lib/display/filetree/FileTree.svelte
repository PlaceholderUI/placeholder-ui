<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { FileTreeIcons, FileTreeNode, FileTreeNodeIcon } from './FileTreeNode.js';
	import type { ContextMenuItem } from '#lib/ui/ContextMenu.svelte';

	export interface FileTreeDropEvent {
		/** Id of the node that was dragged */
		sourceId: string;
		/** Id of the destination container (folder). Null when dropped at the tree root. */
		targetContainerId: string | null;
		/** Insertion position within the destination container */
		index: number;
	}

	export interface FileTreeProps {
		/** Tree data — bindable so drag/drop reorders write back */
		nodes: FileTreeNode[];
		/**
		 * Currently selected node id (bindable). Setting it programmatically expands
		 * every ancestor folder so the selected row is visible.
		 */
		selectedId?: string;
		/**
		 * Shows a checkbox on every row so several nodes can be checked at once, separately from
		 * the single highlighted `selectedId`. Checking a folder checks everything inside it; a
		 * folder whose contents are only partly checked shows as indeterminate. Default `false`.
		 */
		selectable?: boolean;
		/**
		 * Ids of the checked nodes when `selectable` (bindable). After a checkbox click it lists
		 * every checked node in tree order, including folders whose whole subtree is checked.
		 * Setting a folder's id checks its whole subtree.
		 */
		checkedIds?: string[];
		/** Custom drag group — distinct trees with different groups won't move items between each other */
		group?: string;
		/**
		 * Enable moving nodes: drag-and-drop, and with the keyboard Alt+Arrow keys (Up/Down move
		 * among siblings, Right moves into the folder above, Left moves out of the parent) and
		 * Ctrl+X / Ctrl+V (⌘ on macOS) cut and paste (into a folder, or after a file). Default true.
		 */
		isDraggable?: boolean;
		/**
		 * Accessible name of the tree (`aria-label`). Default `'Files'`. Ignored when
		 * `ariaLabelledby` is set.
		 */
		ariaLabel?: string;
		/** Id of a visible element that names the tree, e.g. a heading (`aria-labelledby`). */
		ariaLabelledby?: string;
		/**
		 * Keyboard move instructions read by screen readers as each row's description while
		 * `isDraggable` is true. Pass `''` to omit them.
		 */
		moveInstructions?: string;
		/** Renders the label portion of a row. Receives the node. */
		nodeContent?: Snippet<[FileTreeNode]>;
		/**
		 * Renders a trailing action bar for a row (e.g. View / Edit / Add buttons).
		 * Called with the node so actions can vary per node/type.
		 * Rendered as a real sibling of the row button — so it may safely contain
		 * interactive elements (links, buttons) and clicks won't select the row.
		 */
		nodeActions?: Snippet<[FileTreeNode]>;
		/**
		 * When the action bar appears: `'selected'` (default), `'hover'`, or `'always'`.
		 * The bar is hidden automatically while a drag is in progress.
		 */
		nodeActionsTrigger?: 'selected' | 'hover' | 'always';
		/**
		 * Where the action bar sits within the row:
		 * `'end'` (default) pins it to the row's right edge;
		 * `'beside'` places it immediately after the label — useful for
		 * full-width trees where the right edge is far from the name.
		 */
		nodeActionsPlacement?: 'end' | 'beside';
		/**
		 * When `false`, folders cannot be collapsed — they always render expanded
		 * and clicking a folder row selects it without toggling. Default `true`.
		 */
		collapsible?: boolean;
		/**
		 * When `true`, each row's label gets a `title` attribute with the node name,
		 * so truncated names show a native tooltip on hover. Default `false`.
		 */
		showTitles?: boolean;
		/**
		 * When `false`, rows show no file or folder icon (including `node.icon`, `nodeIcon` and
		 * `icons`) and the name follows the chevron directly. The chevron still shows. Default `true`.
		 */
		showIcons?: boolean;
		/**
		 * Tree-wide icon overrides (raw SVG strings) for files, folders, open folders and the
		 * chevron. Omitted entries keep the built-in icons.
		 */
		icons?: FileTreeIcons;
		/**
		 * Picks an icon per node, e.g. by file extension. Return `undefined` to fall back to `icons`.
		 * Precedence: `node.icon` → `nodeIcon(node, expanded)` → `icons` → built-in.
		 */
		nodeIcon?: FileTreeNodeIcon;
		/**
		 * Returns the context-menu items shown when a node is right-clicked.
		 * Return `[]` (or omit the prop) to leave the native browser menu in place.
		 * Called with the right-clicked node, so items can vary per node/type.
		 */
		menuItems?: (node: FileTreeNode) => ContextMenuItem[];
		/** Minimum width of the context menu. */
		menuMinWidth?: string;
		/** Fires when a row is clicked, or chosen with Enter (or Space without `selectable`). */
		onSelect?: (node: FileTreeNode) => void;
		/**
		 * Fires when a node is double-clicked (e.g. to open a file), or when Enter is pressed on the
		 * already selected row. A double-click also fires `onSelect` first.
		 */
		onDoubleClick?: (node: FileTreeNode) => void;
		/** Fires when a node is right-clicked, before the menu opens. Call `preventDefault()` yourself only if you also omit `menuItems`. */
		onContextMenu?: (node: FileTreeNode, event: MouseEvent) => void;
		/**
		 * Fires when the user changes which nodes are checked: a checkbox click, or a drop that
		 * moves a node into or out of a checked folder. Receives the new `checkedIds`.
		 */
		onCheck?: (checkedIds: string[]) => void;
		/**
		 * Fires after a node is moved by drag/drop or with the keyboard. Receives the moved id and
		 * the destination container id.
		 */
		onDrop?: (event: FileTreeDropEvent) => void;
		/** Fires after any change to the tree (currently only moves). Receives the new tree. */
		onChange?: (nodes: FileTreeNode[]) => void;
		class?: string;
	}
</script>

<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { tick, untrack } from 'svelte';
	import FileTreeItem from './FileTreeItem.svelte';
	import {
		expandTo,
		findNode,
		findPath,
		getCheckStates,
		isAncestor,
		moveNode,
		normalizeChecked,
		toggleChecked
	} from './FileTreeNode.js';
	import { droppable, type DragContext } from '#lib/util/DragDrop.js';
	import ContextMenu from '#lib/ui/ContextMenu.svelte';
	import { rovingFocus } from '#lib/util/RovingFocus.js';
	import { announce } from '#lib/util/Announce.js';

	let {
		nodes = $bindable(),
		selectedId = $bindable(undefined),
		selectable = false,
		checkedIds = $bindable([]),
		group = 'default',
		isDraggable = true,
		ariaLabel = 'Files',
		ariaLabelledby,
		moveInstructions = 'Alt+Arrow keys move this item. Ctrl+X, then Ctrl+V on a folder or file, moves it there.',
		nodeContent,
		nodeActions,
		nodeActionsTrigger = 'selected',
		nodeActionsPlacement = 'end',
		collapsible = true,
		showTitles = false,
		showIcons = true,
		icons,
		nodeIcon,
		menuItems,
		menuMinWidth = '11.25rem',
		onSelect,
		onDoubleClick,
		onContextMenu,
		onCheck,
		onDrop,
		onChange,
		class: classes = ''
	}: FileTreeProps = $props();

	const checkStates = $derived(selectable ? getCheckStates(nodes, checkedIds) : undefined);

	function handleCheck(node: FileTreeNode) {
		checkedIds = toggleChecked(nodes, checkedIds, node.id);
		onCheck?.(checkedIds);
	}

	/** After a move, a node may have entered or left a checked folder: re-resolve the checked ids. */
	function syncChecked() {
		if (!selectable) return;
		const next = normalizeChecked(nodes, checkedIds);
		const current = new Set(checkedIds);
		if (next.length === current.size && next.every((id) => current.has(id))) return;
		checkedIds = next;
		onCheck?.(next);
	}

	let menuOpen = $state(false);
	/** True while any row is being dragged — used to hide inline node actions. */
	let dragging = $state(false);
	let menuX = $state(0);
	let menuY = $state(0);
	let menuList = $state<ContextMenuItem[]>([]);
	let menuLabel = $state('File actions');

	function handleContextMenu(node: FileTreeNode, event: MouseEvent) {
		onContextMenu?.(node, event);
		if (!menuItems) return;
		const list = menuItems(node);
		if (!list || list.length === 0) return;
		event.preventDefault();
		// Highlight the row that owns the menu.
		selectedId = node.id;
		menuList = list;
		menuLabel = `Actions for ${node.name}`;
		let x = event.clientX;
		let y = event.clientY;
		// Opened from the keyboard (Shift+F10 / Menu key): the coordinates may not be on the
		// row, so open the menu under it instead.
		const row = (event.target as Element | null)?.closest?.('[role="treeitem"]');
		if (row) {
			const r = row.getBoundingClientRect();
			const onRow = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
			if (!onRow || (x === 0 && y === 0)) {
				x = r.left + 16;
				y = r.bottom;
			}
		}
		menuX = x;
		menuY = y;
		menuOpen = true;
	}

	// Reveal the selection: whenever selectedId changes (e.g. set programmatically by
	// the caller), expand every ancestor folder so the selected row is visible.
	// Only selectedId is tracked — collapsing a parent of the current selection
	// afterwards is respected until the selection changes again.
	$effect(() => {
		const id = selectedId;
		if (id === undefined) return;
		untrack(() => {
			if (expandTo(nodes, id)) nodes = nodes;
		});
	});

	const dragType = $derived(`pui-filetree:${group}`);

	function handleSelect(node: FileTreeNode) {
		selectedId = node.id;
		onSelect?.(node);
	}

	function handleToggle(node: FileTreeNode) {
		// Mutate in place — caller's binding sees the change because we reassign the array.
		const found = findNode(nodes, node.id);
		if (!found) return;
		found.node.expanded = !found.node.expanded;
		nodes = nodes;
	}

	/** Moves `sourceId` relative to `targetId`. Returns true when the tree changed. */
	function handleMove(
		sourceId: string,
		targetId: string,
		position: 'before' | 'inside' | 'after'
	): boolean {
		if (!isDraggable) return false;
		if (sourceId === targetId) return false;
		if (isAncestor(nodes, sourceId, targetId)) return false;

		const targetFound = findNode(nodes, targetId);
		if (!targetFound) return false;

		let parentId: string | null;
		let index: number;

		if (position === 'inside') {
			if (targetFound.node.type !== 'folder') return false;
			parentId = targetId;
			index = -1;
			if (!targetFound.node.expanded) targetFound.node.expanded = true;
		} else {
			// before / after: insert as sibling of the target
			const targetParent = findParentOf(nodes, targetId);
			parentId = targetParent ? targetParent.id : null;
			index = targetFound.index + (position === 'after' ? 1 : 0);
		}

		const next = moveNode(nodes, sourceId, { parentId, index });
		if (next !== nodes) {
			nodes = next;
			onDrop?.({ sourceId, targetContainerId: parentId, index });
			onChange?.(next);
			syncChecked();
			return true;
		}
		return false;
	}

	function findParentOf(tree: FileTreeNode[], id: string): FileTreeNode | null {
		for (const n of tree) {
			if (n.children?.some((c) => c.id === id)) return n;
			if (n.children) {
				const found = findParentOf(n.children, id);
				if (found) return found;
			}
		}
		return null;
	}

	function handleRootDrop(ctx: DragContext<{ sourceId: string }>) {
		if (!isDraggable) return;
		const sourceId = ctx.payload.sourceId;
		const next = moveNode(nodes, sourceId, { parentId: null, index: -1 });
		if (next !== nodes) {
			nodes = next;
			onDrop?.({ sourceId, targetContainerId: null, index: next.length - 1 });
			onChange?.(next);
			syncChecked();
		}
	}

	// --- Keyboard (WAI-ARIA tree view) --------------------------------------------------
	// Up/Down/Home/End and the roving tabindex come from the rovingFocus attachment; the rest is here.

	const uid = $props.id();
	const helpId = `${uid}-move-help`;

	let treeEl = $state<HTMLElement>();
	/** Node cut with Ctrl+X, moved by the next Ctrl+V */
	let cutId = $state<string | undefined>(undefined);
	let typeBuffer = '';
	let typeTimer: ReturnType<typeof setTimeout> | undefined;

	const isOpen = (n: FileTreeNode) => n.type === 'folder' && (!collapsible || !!n.expanded);
	const hasKids = (n: FileTreeNode) => n.type === 'folder' && (n.children?.length ?? 0) > 0;

	/** The rendered rows, in display order. */
	function visibleNodes(): FileTreeNode[] {
		const out: FileTreeNode[] = [];
		const walk = (list: FileTreeNode[]) => {
			for (const n of list) {
				out.push(n);
				if (isOpen(n) && n.children) walk(n.children);
			}
		};
		walk(nodes);
		return out;
	}

	function focusNode(id: string) {
		treeEl
			?.querySelector<HTMLElement>(`[role="treeitem"][data-ft-id="${CSS.escape(id)}"]`)
			?.focus();
	}

	/** Enter / Space: what a click does; Enter on the selected row also "opens" it. */
	function activate(node: FileTreeNode, open: boolean) {
		const wasSelected = selectedId === node.id;
		handleSelect(node);
		if (node.type === 'folder' && collapsible && !node.expanded) handleToggle(node);
		if (open && wasSelected) onDoubleClick?.(node);
	}

	function describeLocation(id: string): string {
		const found = findNode(nodes, id);
		const path = findPath(nodes, id);
		if (!found || !path) return '';
		const parent = path.length > 1 ? path[path.length - 2] : null;
		const where = parent ? `in ${parent.name}` : 'at the top level';
		return `${found.index + 1} of ${found.parent.length} ${where}`;
	}

	async function afterMove(id: string) {
		await tick();
		focusNode(id);
		const name = findNode(nodes, id)?.node.name ?? '';
		announce(`Moved ${name}, ${describeLocation(id)}`);
	}

	/** Alt+Arrow: move the node one step. Returns false when the key isn't a move key. */
	function keyboardMove(node: FileTreeNode, key: string): boolean {
		const found = findNode(nodes, node.id);
		if (!found) return false;
		const siblings = found.parent;
		const i = found.index;
		let moved = false;
		let reason = '';
		switch (key) {
			case 'ArrowUp':
				if (i > 0) moved = handleMove(node.id, siblings[i - 1].id, 'before');
				else reason = 'already first';
				break;
			case 'ArrowDown':
				if (i < siblings.length - 1) moved = handleMove(node.id, siblings[i + 1].id, 'after');
				else reason = 'already last';
				break;
			case 'ArrowRight': {
				const prev = siblings[i - 1];
				if (prev?.type === 'folder') moved = handleMove(node.id, prev.id, 'inside');
				else reason = 'no folder above it';
				break;
			}
			case 'ArrowLeft': {
				const parent = findParentOf(nodes, node.id);
				if (parent) moved = handleMove(node.id, parent.id, 'after');
				else reason = 'already at the top level';
				break;
			}
			default:
				return false;
		}
		if (moved) afterMove(node.id);
		else announce(`Can't move ${node.name}${reason ? `: ${reason}` : ''}`);
		return true;
	}

	function paste(target: FileTreeNode) {
		const source = cutId ? findNode(nodes, cutId)?.node : undefined;
		if (!source) {
			cutId = undefined;
			return;
		}
		if (isAncestor(nodes, source.id, target.id)) {
			announce(`Can't move ${source.name} into itself`);
			return;
		}
		const moved = handleMove(source.id, target.id, target.type === 'folder' ? 'inside' : 'after');
		cutId = undefined;
		if (moved) afterMove(source.id);
		else announce(`${source.name} is already there`);
	}

	/** Type-ahead: focus the next visible row whose name starts with the typed text. */
	function typeAhead(char: string, currentId: string) {
		clearTimeout(typeTimer);
		typeTimer = setTimeout(() => (typeBuffer = ''), 500);
		typeBuffer += char.toLowerCase();
		const list = visibleNodes();
		const current = list.findIndex((n) => n.id === currentId);
		// A first letter moves on from the current row; a longer prefix may match it
		const start = typeBuffer.length === 1 ? current + 1 : current;
		for (let k = 0; k < list.length; k++) {
			const n = list[(start + k + list.length) % list.length];
			if (n.name.toLowerCase().startsWith(typeBuffer)) {
				focusNode(n.id);
				return;
			}
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.defaultPrevented) return;
		const target = e.target as HTMLElement | null;
		// Only keys pressed on a row of this tree (not its checkboxes or action buttons)
		if (!target?.matches?.('[role="treeitem"][data-ft-id]')) return;
		if (target.closest('.pui-filetree') !== treeEl) return;
		const found = findNode(nodes, target.dataset.ftId ?? '');
		if (!found) return;
		const node = found.node;
		const mod = e.ctrlKey || e.metaKey;

		if (e.altKey && !mod && !e.shiftKey) {
			if (isDraggable && keyboardMove(node, e.key)) e.preventDefault();
			return;
		}
		if (mod && !e.altKey && !e.shiftKey && isDraggable) {
			const key = e.key.toLowerCase();
			if (key === 'x') {
				e.preventDefault();
				cutId = node.id;
				announce(
					`Cut ${node.name}. Press Ctrl+V on a folder to move it into the folder, or on a file to move it after the file. Escape cancels.`
				);
			} else if (key === 'v' && cutId) {
				e.preventDefault();
				paste(node);
			}
			return;
		}
		if (e.altKey || mod) return;

		switch (e.key) {
			case 'ArrowRight':
				e.preventDefault();
				if (!hasKids(node)) return;
				if (!isOpen(node)) handleToggle(node);
				else if (node.children?.[0]) focusNode(node.children[0].id);
				return;
			case 'ArrowLeft': {
				e.preventDefault();
				if (hasKids(node) && collapsible && node.expanded) {
					handleToggle(node);
					return;
				}
				const parent = findParentOf(nodes, node.id);
				if (parent) focusNode(parent.id);
				return;
			}
			case 'Enter':
				e.preventDefault();
				activate(node, true);
				return;
			case ' ':
				e.preventDefault();
				if (selectable) handleCheck(node);
				else activate(node, false);
				return;
			case 'Escape':
				if (cutId) {
					e.preventDefault();
					e.stopPropagation();
					cutId = undefined;
					announce('Move cancelled');
				}
				return;
			case '*': {
				// Expand every sibling folder
				e.preventDefault();
				let changed = false;
				for (const n of found.parent) {
					if (hasKids(n) && collapsible && !n.expanded) {
						n.expanded = true;
						changed = true;
					}
				}
				if (changed) nodes = nodes;
				return;
			}
			default:
				if (e.key.length === 1 && e.key !== ' ') {
					e.preventDefault();
					typeAhead(e.key, node.id);
				}
		}
	}
</script>

<!-- An empty tree has no rows, so it is a plain container holding the "Empty" message -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={treeEl}
	class="pui-filetree {classes}"
	role={nodes.length > 0 ? 'tree' : undefined}
	aria-label={nodes.length > 0 && !ariaLabelledby ? ariaLabel : undefined}
	aria-labelledby={nodes.length > 0 ? ariaLabelledby : undefined}
	onkeydown={handleKeydown}
	{@attach fromAction(rovingFocus, () => ({
		items: '[role="treeitem"]',
		orientation: 'vertical' as const,
		loop: false,
		activeSelector: '[aria-selected="true"]'
	}))}
	{@attach fromAction(droppable, () => ({
		accepts: isDraggable ? dragType : '__never__',
		onDrop: (ctx) => handleRootDrop(ctx as DragContext<{ sourceId: string }>)
	}))}
>
	{#each nodes as node, i (node.id)}
		<FileTreeItem
			{node}
			depth={0}
			{dragType}
			{selectedId}
			{selectable}
			{checkStates}
			onCheck={handleCheck}
			{isDraggable}
			onSelect={handleSelect}
			{onDoubleClick}
			onToggle={handleToggle}
			onMove={handleMove}
			onContextMenu={handleContextMenu}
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
			onDragState={(d) => (dragging = d)}
			posinset={i + 1}
			setsize={nodes.length}
			{cutId}
			describedby={isDraggable && moveInstructions ? helpId : undefined}
		/>
	{/each}
	{#if nodes.length === 0}
		<div class="ft-empty">Empty</div>
	{/if}
</div>

{#if isDraggable && moveInstructions}
	<!-- Hidden, but still usable as a description through aria-describedby -->
	<span id={helpId} hidden>{moveInstructions}</span>
{/if}

<ContextMenu
	bind:open={menuOpen}
	x={menuX}
	y={menuY}
	items={menuList}
	minWidth={menuMinWidth}
	label={menuLabel}
/>

<style>
	.pui-filetree {
		display: flex;
		flex-direction: column;
		min-height: 5rem;
	}

	.ft-empty {
		padding: 1rem;
		text-align: center;
		color: var(--text-muted, #888);
		font-size: 0.875rem;
		font-style: italic;
	}
</style>
