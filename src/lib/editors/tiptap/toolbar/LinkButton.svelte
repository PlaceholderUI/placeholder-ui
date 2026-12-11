<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import ToolbarButton, { trackEditor } from './ToolbarButton.svelte';
	import { iconLink } from '#lib/icon/index.js';

	interface Props {
		editor: Editor;
	}

	let { editor }: Props = $props();

	let showLinkInput = $state(false);
	let linkUrl = $state('');
	let linkOpenInNewTab = $state(false);
	let linkInputElement: HTMLInputElement | undefined = $state();
	let linkDropdownElement: HTMLDivElement | undefined = $state();

	const toggleLink = () => {
		const attrs = editor.getAttributes('link');
		linkUrl = attrs?.href || '';
		linkOpenInNewTab = attrs?.target === '_blank';
		showLinkInput = !showLinkInput;

		if (showLinkInput) {
			setTimeout(() => {
				linkInputElement?.focus();
				linkInputElement?.select();
			}, 0);
		}
	};

	// Pass target/rel explicitly (null when off) so the Link extension's defaults never apply.
	const getLinkAttrs = () => ({
		href: linkUrl,
		target: linkOpenInNewTab ? '_blank' : null,
		rel: linkOpenInNewTab ? 'noopener noreferrer' : null
	});

	const setLink = () => {
		if (linkUrl === '') {
			editor.chain().focus().extendMarkRange('link').unsetLink().run();
		} else {
			editor.chain().focus().extendMarkRange('link').setLink(getLinkAttrs()).run();
		}
		showLinkInput = false;
		linkUrl = '';
		linkOpenInNewTab = false;
	};

	const updateLinkTarget = () => {
		if (!linkUrl) return;

		const linkAttrs = getLinkAttrs();

		if (editor.isActive('link')) {
			editor.chain().focus().extendMarkRange('link').setLink(linkAttrs).run();
		} else if (!editor.state.selection.empty) {
			editor.chain().focus().setLink(linkAttrs).run();
		}
	};

	const removeLink = () => {
		editor.chain().focus().extendMarkRange('link').unsetLink().run();
		showLinkInput = false;
		linkUrl = '';
		linkOpenInNewTab = false;
	};

	const closeLinkInput = () => {
		showLinkInput = false;
		linkUrl = '';
		linkOpenInNewTab = false;
		// Return focus to the editor (restoring its selection) instead of leaving it on <body>.
		editor.commands.focus();
	};

	const handleLinkKeydown = (e: KeyboardEvent) => {
		if (e.key === 'Enter') {
			e.preventDefault();
			setLink();
		}
	};

	// Escape anywhere in the popup closes it; stop it here so an enclosing dialog stays open.
	const handleDropdownKeydown = (e: KeyboardEvent) => {
		if (e.key === 'Escape' && !e.defaultPrevented) {
			e.preventDefault();
			e.stopPropagation();
			closeLinkInput();
		}
	};
</script>

<div style="position: relative; display: inline-block;">
	<ToolbarButton
		icon={iconLink}
		title="Link"
		active={trackEditor(editor).isActive('link')}
		expanded={showLinkInput}
		haspopup="dialog"
		onclick={toggleLink}
	/>

	{#if showLinkInput}
		<div
			class="link-dropdown"
			role="dialog"
			aria-label="Link"
			tabindex="-1"
			bind:this={linkDropdownElement}
			onkeydown={handleDropdownKeydown}
		>
			<div class="link-input-row">
				<input
					type="text"
					bind:this={linkInputElement}
					bind:value={linkUrl}
					onkeydown={handleLinkKeydown}
					placeholder="Enter URL"
					aria-label="Link URL"
					class="link-input"
				/>
				<button
					type="button"
					onclick={setLink}
					class="link-submit-button"
					title="Apply"
					aria-label="Apply link"
				>
					<span aria-hidden="true">✓</span>
				</button>
				{#if trackEditor(editor).isActive('link')}
					<button
						type="button"
						onclick={removeLink}
						class="link-remove-button"
						title="Remove Link"
						aria-label="Remove link"
					>
						<span aria-hidden="true">✕</span>
					</button>
				{/if}
			</div>
			<label class="link-checkbox-label">
				<input
					type="checkbox"
					bind:checked={linkOpenInNewTab}
					onchange={updateLinkTarget}
					class="link-checkbox"
				/>
				<span>Open in new tab</span>
			</label>
		</div>
	{/if}
</div>

<style>
	.link-dropdown {
		position: absolute;
		top: 100%;
		left: 0;
		margin-top: 0.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.5rem;
		background: var(--paper-body-bg);
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
		z-index: 1000;
		min-width: 20rem;
	}

	:global(.dark) .link-dropdown {
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
	}

	.link-input-row {
		display: flex;
		gap: 0.25rem;
	}

	.link-input {
		flex: 1;
		padding: 0.375rem 0.625rem;
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius-sm);
		font-size: 0.875rem;
		outline: none;
		font-family: inherit;
		background: var(--paper-body-bg);
		color: var(--text-color);
	}

	.link-input::placeholder {
		color: var(--placeholder-color);
	}

	.link-input:focus {
		border-color: var(--ui-primary);
		box-shadow: 0 0 0 2px rgba(var(--ui-primary-rgbc), 0.1);
	}

	:global(.dark) .link-input:focus {
		border-color: var(--ui-accent);
		box-shadow: 0 0 0 2px rgba(var(--ui-accent-rgbc), 0.1);
	}

	.link-checkbox-label {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		font-size: 0.875rem;
		color: var(--text-color);
		cursor: pointer;
		user-select: none;
	}

	.link-checkbox {
		width: 1rem;
		height: 1rem;
		cursor: pointer;
		accent-color: var(--ui-primary);
	}

	:global(.dark) .link-checkbox {
		accent-color: var(--ui-accent);
	}

	.link-checkbox-label:hover {
		color: var(--ui-primary-text-color);
	}

	:global(.dark) .link-checkbox-label:hover {
		color: var(--ui-accent);
	}

	.link-submit-button {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.375rem 0.75rem;
		border: none;
		background: var(--ui-primary);
		color: var(--ui-primary-contrast-color);
		border-radius: var(--ui-radius-sm);
		cursor: pointer;
		font-size: 1rem;
		font-weight: bold;
		transition: background 0.15s ease;
	}

	.link-submit-button:hover {
		background: var(--ui-primary-hover-color);
	}

	:global(.dark) .link-submit-button {
		background: var(--ui-accent);
		color: var(--ui-accent-contrast-color);
	}

	:global(.dark) .link-submit-button:hover {
		background: var(--ui-accent-hover-color);
	}

	.link-remove-button {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.375rem 0.75rem;
		border: none;
		background: var(--ui-tertiary);
		color: var(--ui-tertiary-contrast-color);
		border-radius: var(--ui-radius-sm);
		cursor: pointer;
		font-size: 1rem;
		font-weight: bold;
		transition: background 0.15s ease;
	}

	.link-remove-button:hover {
		background: var(--ui-tertiary-hover-color);
	}

	:global(.dark) .link-remove-button {
		background: var(--ui-accent);
		color: var(--ui-accent-contrast-color);
	}

	:global(.dark) .link-remove-button:hover {
		background: var(--ui-accent-hover-color);
	}
</style>
