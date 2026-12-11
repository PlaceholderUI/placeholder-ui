<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import { tick } from 'svelte';
	import ToolbarButton, { trackEditor } from './ToolbarButton.svelte';
	import { iconTable } from '#lib/icon/index.js';

	interface Props {
		/** The TipTap editor the button acts on */
		editor: Editor;
	}

	let { editor }: Props = $props();

	let showMenu = $state(false);
	let hoverRows = $state(0);
	let hoverCols = $state(0);
	/** Grid cell that holds the tab stop (roving tabindex), 0-based */
	let focusRow = $state(0);
	let focusCol = $state(0);

	let wrapper: HTMLDivElement | undefined = $state();
	let menu: HTMLDivElement | undefined = $state();

	const GRID_SIZE = 6;

	const trigger = () => wrapper?.querySelector<HTMLButtonElement>('.toolbar-button');

	/** Moves focus to the first enabled control in the popup once it has rendered */
	const focusFirst = async () => {
		await tick();
		menu?.querySelector<HTMLButtonElement>('button:not(:disabled):not([tabindex="-1"])')?.focus();
	};

	const openMenu = () => {
		showMenu = true;
		hoverRows = 0;
		hoverCols = 0;
		focusRow = 0;
		focusCol = 0;
		focusFirst();
	};

	/** Closes the popup; `restoreFocus` returns focus to the trigger (Escape) */
	const closeMenu = (restoreFocus = false) => {
		showMenu = false;
		hoverRows = 0;
		hoverCols = 0;
		if (restoreFocus) trigger()?.focus();
	};

	const toggleMenu = () => {
		if (showMenu) closeMenu();
		else openMenu();
	};

	const insertTable = (rows: number, cols: number) => {
		editor.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run();
		showMenu = false;
	};

	const runCommand = (command: () => boolean) => {
		command();
		showMenu = false;
	};

	const onkeydown = (event: KeyboardEvent) => {
		if (!showMenu || event.key !== 'Escape' || event.defaultPrevented) return;
		event.preventDefault();
		event.stopPropagation();
		closeMenu(true);
	};

	/** Closes the popup when focus moves to an element outside it (e.g. Tab past the last item) */
	const onfocusout = (event: FocusEvent) => {
		const next = event.relatedTarget as Node | null;
		if (showMenu && next && !wrapper?.contains(next)) closeMenu();
	};

	// Close on a pointer press outside the trigger and popup
	$effect(() => {
		if (!showMenu) return;
		const onpointerdown = (event: PointerEvent) => {
			if (!wrapper?.contains(event.target as Node)) closeMenu();
		};
		document.addEventListener('pointerdown', onpointerdown, true);
		return () => document.removeEventListener('pointerdown', onpointerdown, true);
	});

	const previewSize = (row: number, col: number) => {
		hoverRows = row + 1;
		hoverCols = col + 1;
	};

	/** Arrow keys, Home and End move between the size cells (2D roving tabindex) */
	const onGridKeydown = (event: KeyboardEvent) => {
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		let row = focusRow;
		let col = focusCol;
		const max = GRID_SIZE - 1;
		switch (event.key) {
			case 'ArrowRight':
				col = Math.min(col + 1, max);
				break;
			case 'ArrowLeft':
				col = Math.max(col - 1, 0);
				break;
			case 'ArrowDown':
				row = Math.min(row + 1, max);
				break;
			case 'ArrowUp':
				row = Math.max(row - 1, 0);
				break;
			case 'Home':
				col = 0;
				break;
			case 'End':
				col = max;
				break;
			default:
				return;
		}
		event.preventDefault();
		event.stopPropagation();
		focusRow = row;
		focusCol = col;
		menu?.querySelector<HTMLButtonElement>(`[data-row="${row}"][data-col="${col}"]`)?.focus();
	};
</script>

<!-- Wrapper only catches Escape and focus leaving from the trigger and popup -->
<div
	bind:this={wrapper}
	style="position: relative; display: inline-block;"
	role="presentation"
	{onkeydown}
	{onfocusout}
>
	<ToolbarButton
		icon={iconTable}
		title="Table"
		active={showMenu || trackEditor(editor).isActive('table')}
		expanded={showMenu}
		haspopup="dialog"
		onclick={toggleMenu}
	/>

	{#if showMenu}
		<div
			bind:this={menu}
			class="table-menu"
			role="dialog"
			aria-label={trackEditor(editor).isActive('table') ? 'Table actions' : 'Insert table'}
		>
			{#if trackEditor(editor).isActive('table')}
				<div class="menu-title">Table actions</div>
				<button
					class="menu-item"
					type="button"
					onclick={() => runCommand(() => editor.chain().focus().addRowBefore().run())}
				>
					Add row above
				</button>
				<button
					class="menu-item"
					type="button"
					onclick={() => runCommand(() => editor.chain().focus().addRowAfter().run())}
				>
					Add row below
				</button>
				<button
					class="menu-item"
					type="button"
					onclick={() => runCommand(() => editor.chain().focus().addColumnBefore().run())}
				>
					Add column left
				</button>
				<button
					class="menu-item"
					type="button"
					onclick={() => runCommand(() => editor.chain().focus().addColumnAfter().run())}
				>
					Add column right
				</button>

				<div class="menu-divider"></div>

				<button
					class="menu-item"
					type="button"
					onclick={() => runCommand(() => editor.chain().focus().toggleHeaderRow().run())}
				>
					Toggle header row
				</button>
				<button
					class="menu-item"
					type="button"
					disabled={!editor.can().mergeCells()}
					onclick={() => runCommand(() => editor.chain().focus().mergeCells().run())}
				>
					Merge cells
				</button>
				<button
					class="menu-item"
					type="button"
					disabled={!editor.can().splitCell()}
					onclick={() => runCommand(() => editor.chain().focus().splitCell().run())}
				>
					Split cell
				</button>

				<div class="menu-divider"></div>

				<button
					class="menu-item"
					type="button"
					onclick={() => runCommand(() => editor.chain().focus().deleteRow().run())}
				>
					Delete row
				</button>
				<button
					class="menu-item"
					type="button"
					onclick={() => runCommand(() => editor.chain().focus().deleteColumn().run())}
				>
					Delete column
				</button>
				<button
					class="menu-item danger"
					type="button"
					onclick={() => runCommand(() => editor.chain().focus().deleteTable().run())}
				>
					Delete table
				</button>
			{:else}
				<div class="menu-title">Insert table</div>
				<div
					class="size-grid"
					role="presentation"
					onmouseleave={() => {
						hoverRows = 0;
						hoverCols = 0;
					}}
					onkeydown={onGridKeydown}
				>
					{#each Array(GRID_SIZE) as _, row}
						{#each Array(GRID_SIZE) as _, col}
							<button
								class="size-cell"
								class:highlighted={row < hoverRows && col < hoverCols}
								type="button"
								data-row={row}
								data-col={col}
								tabindex={row === focusRow && col === focusCol ? 0 : -1}
								aria-label="Insert {row + 1} by {col + 1} table"
								onmouseenter={() => previewSize(row, col)}
								onfocus={(event) => {
									focusRow = row;
									focusCol = col;
									// Preview for keyboard focus; opening with the mouse keeps "Select size"
									if (event.currentTarget.matches(':focus-visible')) previewSize(row, col);
								}}
								onclick={() => insertTable(row + 1, col + 1)}
							></button>
						{/each}
					{/each}
				</div>
				<div class="size-label" aria-hidden="true">
					{hoverRows > 0 ? `${hoverRows} × ${hoverCols}` : 'Select size'}
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.table-menu {
		position: absolute;
		top: 100%;
		left: 0;
		margin-top: 0.25rem;
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 0.5rem;
		background: var(--paper-body-bg);
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
		z-index: 1000;
		min-width: 11.25rem;
	}

	:global(.dark) .table-menu {
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
	}

	.menu-title {
		font-size: 0.6875rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		padding: 2px 0.5rem 0.375rem 0.5rem;
	}

	.menu-item {
		padding: 0.375rem 0.5rem;
		border: none;
		background: transparent;
		color: var(--text-color);
		font-size: 0.8125rem;
		text-align: left;
		border-radius: var(--ui-radius-sm);
		cursor: pointer;
		transition: background 0.15s ease;
		white-space: nowrap;
	}

	.menu-item:hover:not(:disabled) {
		background: rgba(var(--ui-primary-rgbc), 0.1);
	}

	:global(.dark) .menu-item:hover:not(:disabled) {
		background: rgba(var(--ui-accent-rgbc), 0.1);
	}

	.menu-item:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.menu-item.danger {
		color: #dc3545;
	}

	:global(.dark) .menu-item.danger {
		color: #ea868f;
	}

	.menu-item:focus-visible,
	.size-cell:focus-visible {
		outline: 0.125rem solid var(--ui-focus-color);
		outline-offset: 1px;
	}

	.menu-divider {
		height: 1px;
		background: var(--border-color);
		margin: 0.25rem 0;
	}

	.size-grid {
		display: grid;
		grid-template-columns: repeat(6, 1.25rem);
		gap: 0.1875rem;
		padding: 0 0.5rem;
		justify-content: center;
	}

	.size-cell {
		width: 1.25rem;
		height: 1.25rem;
		padding: 0;
		border: 1px solid var(--border-color);
		border-radius: 0.1875rem;
		background: var(--paper-body-bg);
		cursor: pointer;
		transition: all 0.1s ease;
	}

	.size-cell.highlighted {
		background: var(--ui-tertiary);
		border-color: var(--ui-tertiary-text-color);
	}

	:global(.dark) .size-cell.highlighted {
		background: var(--ui-accent);
		border-color: var(--ui-accent-text-color);
	}

	.size-label {
		text-align: center;
		font-size: 0.75rem;
		color: var(--text-muted);
		padding: 0.375rem 0 2px 0;
	}
</style>
