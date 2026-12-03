export type FileTreeNodeType = 'file' | 'folder';

export interface FileTreeNode {
	/** Unique identifier within the tree */
	id: string;
	/** Display label */
	name: string;
	type: FileTreeNodeType;
	/** Present on folders. Absent (or empty) on files. */
	children?: FileTreeNode[];
	/** Persisted open/closed state for folders */
	expanded?: boolean;
	/** Optional custom icon (raw SVG string). Overrides the tree's `nodeIcon` and `icons`. */
	icon?: string;
	/** Arbitrary application data ignored by the component */
	data?: unknown;
}

/** Tree-wide icon overrides (raw SVG strings). Any omitted entry falls back to the built-in icon. */
export interface FileTreeIcons {
	/** Icon for file rows. Default `iconFile`. */
	file?: string;
	/** Icon for folder rows. Default `iconFolder`. */
	folder?: string;
	/** Icon for expanded folders. Defaults to `folder`. */
	folderOpen?: string;
	/** Expand/collapse chevron. Should point right — it rotates 90° when the folder is open. Default `iconChevronRight`. */
	chevron?: string;
}

/**
 * Picks an icon for a node (e.g. by file extension). Return `undefined` to fall back to `icons`.
 * A node's own `icon` still takes precedence.
 */
export type FileTreeNodeIcon = (node: FileTreeNode, expanded: boolean) => string | undefined;

/** A node's checkbox state in a `selectable` tree. */
export type FileTreeCheckState = 'checked' | 'unchecked' | 'indeterminate';

export interface FileTreeDropTarget {
	/** Parent id — null for tree root */
	parentId: string | null;
	/** Insertion index within parent.children. -1 means append at end (used when dropping INTO an empty folder). */
	index: number;
}

interface Found {
	node: FileTreeNode;
	parent: FileTreeNode[];
	index: number;
}

export function findNode(nodes: FileTreeNode[], id: string): Found | null {
	for (let i = 0; i < nodes.length; i++) {
		const n = nodes[i];
		if (n.id === id) return { node: n, parent: nodes, index: i };
		if (n.children) {
			const found = findNode(n.children, id);
			if (found) return found;
		}
	}
	return null;
}

export function findParent(nodes: FileTreeNode[], id: string): FileTreeNode | null {
	for (const n of nodes) {
		if (n.children?.some((c) => c.id === id)) return n;
		if (n.children) {
			const found = findParent(n.children, id);
			if (found) return found;
		}
	}
	return null;
}

/** Returns the chain of nodes from the root down to (and including) `id`, or null if not found. */
export function findPath(nodes: FileTreeNode[], id: string): FileTreeNode[] | null {
	for (const n of nodes) {
		if (n.id === id) return [n];
		if (n.children) {
			const sub = findPath(n.children, id);
			if (sub) return [n, ...sub];
		}
	}
	return null;
}

/**
 * Expands every ancestor folder of `id` so the node is visible. Mutates the tree in place.
 * Returns true if any folder's expanded state changed.
 */
export function expandTo(nodes: FileTreeNode[], id: string): boolean {
	const path = findPath(nodes, id);
	if (!path) return false;
	let changed = false;
	for (const n of path.slice(0, -1)) {
		if (n.type === 'folder' && !n.expanded) {
			n.expanded = true;
			changed = true;
		}
	}
	return changed;
}

/** True if `ancestorId` is `id` or an ancestor of `id` in the tree. */
export function isAncestor(nodes: FileTreeNode[], ancestorId: string, id: string): boolean {
	const found = findNode(nodes, ancestorId);
	if (!found) return false;
	const stack: FileTreeNode[] = [found.node];
	while (stack.length) {
		const n = stack.pop()!;
		if (n.id === id) return true;
		if (n.children) stack.push(...n.children);
	}
	return false;
}

/**
 * Moves the node identified by `sourceId` to `target`.
 * Returns a new tree array; the input is not mutated.
 * Returns the original tree unchanged if the move is illegal
 * (source missing, target inside source's subtree, etc.).
 */
export function moveNode(
	tree: FileTreeNode[],
	sourceId: string,
	target: FileTreeDropTarget
): FileTreeNode[] {
	if (target.parentId && isAncestor(tree, sourceId, target.parentId)) {
		return tree;
	}

	const clone = cloneTree(tree);
	const found = findNode(clone, sourceId);
	if (!found) return tree;

	const [removed] = found.parent.splice(found.index, 1);

	let destChildren: FileTreeNode[];
	if (target.parentId === null) {
		destChildren = clone;
	} else {
		const destParent = findNode(clone, target.parentId);
		if (!destParent || destParent.node.type !== 'folder') {
			// roll back
			found.parent.splice(found.index, 0, removed);
			return tree;
		}
		if (!destParent.node.children) destParent.node.children = [];
		destChildren = destParent.node.children;
	}

	// Adjust index if removing from same parent shifted positions
	let insertAt = target.index;
	if (target.index === -1) insertAt = destChildren.length;
	else if (found.parent === destChildren && found.index < target.index) insertAt--;

	destChildren.splice(insertAt, 0, removed);
	return clone;
}

/**
 * Resolves the checkbox state of every node from a list of checked ids. A checked folder
 * checks its whole subtree; a folder with children is checked when all of them are, and
 * indeterminate when only some are. Ids not in the tree are ignored.
 */
export function getCheckStates(
	nodes: FileTreeNode[],
	checkedIds: Iterable<string>
): Map<string, FileTreeCheckState> {
	const checked = new Set(checkedIds);
	const states = new Map<string, FileTreeCheckState>();

	const visit = (node: FileTreeNode, inherited: boolean): FileTreeCheckState => {
		const self = inherited || checked.has(node.id);
		let state: FileTreeCheckState = self ? 'checked' : 'unchecked';
		if (node.children?.length) {
			let all = true;
			let none = true;
			// Visit every child (no early exit) so each one gets a state.
			for (const child of node.children) {
				const childState = visit(child, self);
				if (childState !== 'checked') all = false;
				if (childState !== 'unchecked') none = false;
			}
			state = all ? 'checked' : none ? 'unchecked' : 'indeterminate';
		}
		states.set(node.id, state);
		return state;
	};

	for (const node of nodes) visit(node, false);
	return states;
}

/**
 * Lists every checked node in tree order, folders whose whole subtree is checked included.
 * Expands checked folder ids to their subtree and drops ids no longer in the tree. Call it
 * after editing the tree yourself to bring `checkedIds` back in line.
 */
export function normalizeChecked(nodes: FileTreeNode[], checkedIds: Iterable<string>): string[] {
	const states = getCheckStates(nodes, checkedIds);
	const out: string[] = [];
	const walk = (list: FileTreeNode[]) => {
		for (const n of list) {
			if (states.get(n.id) === 'checked') out.push(n.id);
			if (n.children) walk(n.children);
		}
	};
	walk(nodes);
	return out;
}

/**
 * Toggles the checkbox of `id`: checks or unchecks the node and its whole subtree (an
 * indeterminate folder becomes checked), then updates its ancestor folders.
 * Returns the new checked ids, normalized as by `normalizeChecked`.
 */
export function toggleChecked(
	nodes: FileTreeNode[],
	checkedIds: Iterable<string>,
	id: string
): string[] {
	const path = findPath(nodes, id);
	if (!path) return normalizeChecked(nodes, checkedIds);

	const states = getCheckStates(nodes, checkedIds);
	const check = states.get(id) !== 'checked';
	const next = new Set<string>();
	for (const [nodeId, state] of states) if (state === 'checked') next.add(nodeId);

	const stack: FileTreeNode[] = [path[path.length - 1]];
	while (stack.length) {
		const n = stack.pop()!;
		if (check) next.add(n.id);
		else next.delete(n.id);
		if (n.children) stack.push(...n.children);
	}
	// A checked ancestor would re-check the whole subtree, so unchecking clears them all.
	if (!check) for (const ancestor of path.slice(0, -1)) next.delete(ancestor.id);

	return normalizeChecked(nodes, next);
}

function cloneTree(nodes: FileTreeNode[]): FileTreeNode[] {
	return nodes.map((n) => ({
		...n,
		children: n.children ? cloneTree(n.children) : n.children
	}));
}
