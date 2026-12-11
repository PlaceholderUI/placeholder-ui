<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import ToolbarButton from './ToolbarButton.svelte';
	import { iconAlertTriangle } from '#lib/icon/index.js';

	interface Props {
		editor: Editor;
	}

	let { editor }: Props = $props();

	const uid = $props.id();
	const headingId = `${uid}-heading`;
	const titleInputId = `${uid}-title`;
	const variantLabelId = `${uid}-variant-label`;

	let wrapperElement: HTMLDivElement | undefined = $state();
	let showDialog = $state(false);
	let dialogElement: HTMLDivElement | undefined = $state();
	let titleInputElement: HTMLInputElement | undefined = $state();
	let selectedVariant = $state('default');
	let alertTitle = $state('Alert');

	const variants = [
		{ value: 'default', label: 'Default', color: 'var(--ui-accent)' },
		{ value: 'warning', label: 'Warning', color: '#ffc107' },
		{ value: 'danger', label: 'Danger', color: '#dc3545' }
	];

	const toggleDialog = () => {
		showDialog = !showDialog;
		if (showDialog) {
			// Focus and select the title input when dialog opens
			setTimeout(() => {
				titleInputElement?.focus();
				titleInputElement?.select();
			}, 0);
		}
	};

	const insertAlert = () => {
		editor
			.chain()
			.focus()
			.setAlert({
				variant: selectedVariant,
				title: alertTitle || 'Alert'
			})
			.run();

		showDialog = false;
		// Reset to defaults
		selectedVariant = 'default';
		alertTitle = 'Alert';
	};

	const closeDialog = () => {
		showDialog = false;
		selectedVariant = 'default';
		alertTitle = 'Alert';
		// Return focus to the trigger so keyboard users are not dropped on <body>
		wrapperElement?.querySelector<HTMLButtonElement>('button.toolbar-button')?.focus();
	};

	const handleDialogKeydown = (event: KeyboardEvent) => {
		if (event.key !== 'Escape' || event.defaultPrevented) return;
		event.preventDefault();
		// Keep an enclosing Dialog/Drawer from closing as well
		event.stopPropagation();
		closeDialog();
	};
</script>

<div style="position: relative; display: inline-block;" bind:this={wrapperElement}>
	<ToolbarButton
		icon={iconAlertTriangle}
		title="Alert"
		active={showDialog}
		expanded={showDialog}
		haspopup="dialog"
		onclick={toggleDialog}
	/>

	{#if showDialog}
		<div
			class="alert-dialog"
			role="dialog"
			aria-labelledby={headingId}
			tabindex="-1"
			bind:this={dialogElement}
			onkeydown={handleDialogKeydown}
		>
			<div class="dialog-header">
				<h4 id={headingId}>Alert</h4>
			</div>

			<div class="dialog-body">
				<div class="form-group">
					<label for={titleInputId}>Title</label>
					<input
						id={titleInputId}
						type="text"
						bind:this={titleInputElement}
						bind:value={alertTitle}
						placeholder="Enter alert title"
						class="form-input"
					/>
				</div>

				<div class="form-group">
					<span class="group-label" id={variantLabelId}>Variant</span>
					<div class="variant-grid" role="group" aria-labelledby={variantLabelId}>
						{#each variants as variant}
							<button
								class="variant-button"
								class:active={selectedVariant === variant.value}
								aria-pressed={selectedVariant === variant.value}
								style="border-left: 4px solid {variant.color}"
								onclick={() => (selectedVariant = variant.value)}
								type="button"
							>
								{variant.label}
							</button>
						{/each}
					</div>
				</div>
			</div>

			<div class="dialog-footer">
				<button class="btn btn-secondary" onclick={closeDialog} type="button"> Cancel </button>
				<button class="btn btn-primary" onclick={insertAlert} type="button"> Insert </button>
			</div>
		</div>
	{/if}
</div>

<style>
	.alert-dialog {
		position: absolute;
		top: 100%;
		right: 0;
		margin-top: 0.25rem;
		display: flex;
		flex-direction: column;
		background: var(--paper-body-bg);
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
		z-index: 1000;
		min-width: 18.75rem;
		max-width: 21.875rem;
	}

	:global(.dark) .alert-dialog {
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
	}

	.dialog-header {
		padding: 0.75rem 1rem;
		border-bottom: 1px solid var(--border-color);
	}

	.dialog-header h4 {
		margin: 0;
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--text-color);
	}

	.dialog-body {
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.form-group {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.form-group label,
	.form-group .group-label {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--text-color);
	}

	.form-input {
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius-sm);
		background: var(--input-bg);
		color: var(--text-color);
		font-size: 0.8125rem;
		font-family: inherit;
	}

	.form-input:focus {
		outline: none;
		border-color: var(--ui-primary);
	}

	:global(.dark) .form-input:focus {
		border-color: var(--ui-accent);
	}

	.variant-grid {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.variant-button {
		width: 100%;
		padding: 0.625rem 0.75rem;
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius-sm);
		background: var(--paper-body-bg);
		color: var(--text-color);
		font-size: 0.8125rem;
		font-weight: 500;
		cursor: pointer;
		transition: all 0.15s ease;
		text-align: left;
	}

	.variant-button:hover {
		background: var(--page-bg);
	}

	.variant-button.active {
		background: var(--page-bg);
		border-color: var(--ui-primary);
		font-weight: 600;
	}

	:global(.dark) .variant-button.active {
		border-color: var(--ui-accent);
	}

	.dialog-footer {
		padding: 0.75rem 1rem;
		border-top: 1px solid var(--border-color);
		display: flex;
		gap: 0.5rem;
		justify-content: flex-end;
	}

	.btn {
		padding: 0.375rem 1rem;
		border: none;
		border-radius: var(--ui-radius-sm);
		font-size: 0.8125rem;
		font-weight: 500;
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.btn-secondary {
		background: var(--page-bg);
		color: var(--text-color);
		border: 1px solid var(--border-color);
	}

	.btn-secondary:hover {
		background: var(--border-color);
	}

	.btn-primary {
		background: var(--ui-primary);
		color: var(--ui-primary-contrast-color);
	}

	.btn-primary:hover {
		opacity: 0.9;
	}

	:global(.dark) .btn-primary {
		background: var(--ui-accent);
		color: var(--ui-accent-contrast-color);
	}
</style>
