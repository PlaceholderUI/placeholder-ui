<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import { tick } from 'svelte';
	import ToolbarButton from './ToolbarButton.svelte';
	import { iconPhoto } from '#lib/icon/index.js';
	import { ImageAsset } from '#lib/models/ImageAsset.js';
	import type { ImagePickResult } from '../TipTap.svelte';

	interface Props {
		editor: Editor;
		/** Upload a file from the user's device; returns the image URL or null */
		onImageUpload?: (file: File) => Promise<string | null>;
		/** Open the app's own image picker; returns the chosen image or null */
		onImagePick?: () => Promise<ImagePickResult | ImageAsset | null>;
	}

	let { editor, onImageUpload, onImagePick }: Props = $props();

	const uid = $props.id();
	const menuId = `${uid}-menu`;

	let fileInputElement: HTMLInputElement | undefined = $state();
	let wrapperElement: HTMLDivElement | undefined = $state();
	let menuElement: HTMLDivElement | undefined = $state();
	let showMenu = $state(false);

	const hasBoth = $derived(!!onImageUpload && !!onImagePick);

	const getTrigger = () => wrapperElement?.querySelector<HTMLButtonElement>('.toolbar-button');

	const getMenuItems = () =>
		Array.from(menuElement?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);

	/** Opens the menu and moves focus to its first (or last) item, as in the WAI-ARIA menu button pattern */
	const openMenu = async (focus: 'first' | 'last' = 'first') => {
		showMenu = true;
		await tick();
		const items = getMenuItems();
		(focus === 'last' ? items[items.length - 1] : items[0])?.focus();
	};

	/** Closes the menu; with `returnFocus`, focus goes back to the trigger button */
	const closeMenu = (returnFocus = false) => {
		showMenu = false;
		if (returnFocus) getTrigger()?.focus();
	};

	const insertImage = (image: ImagePickResult) => {
		const { src, alt, title } = image;
		editor.chain().focus().setImage({ src, alt, title }).run();
	};

	const handleFileSelect = async (event: Event) => {
		const target = event.target as HTMLInputElement;
		const file = target.files?.[0];

		if (!file || !onImageUpload) return;

		try {
			const imageUrl = await onImageUpload(file);

			if (imageUrl) {
				insertImage({ src: imageUrl });
			}
		} catch (error) {
			console.error('Failed to upload image:', error);
		}

		// Reset the input
		if (fileInputElement) {
			fileInputElement.value = '';
		}
	};

	const openFilePicker = () => {
		// Return focus to the trigger before the menu item it was on is removed
		if (showMenu) closeMenu(true);
		fileInputElement?.click();
	};

	const openImagePicker = async () => {
		if (showMenu) closeMenu(true);
		if (!onImagePick) return;

		try {
			const picked = await onImagePick();
			const image = picked instanceof ImageAsset ? picked.toImgAttrs() : picked;

			if (image?.src) {
				insertImage(image);
			}
		} catch (error) {
			console.error('Failed to pick image:', error);
		}
	};

	const handleButtonClick = () => {
		if (hasBoth) {
			if (showMenu) closeMenu();
			else openMenu();
		} else if (onImagePick) {
			openImagePicker();
		} else {
			openFilePicker();
		}
	};

	const handleWindowClick = (event: MouseEvent) => {
		if (showMenu && wrapperElement && !wrapperElement.contains(event.target as Node)) {
			closeMenu();
		}
	};

	const handleWindowKeydown = (event: KeyboardEvent) => {
		// Escape inside the menu is handled by handleMenuKeydown; this covers focus elsewhere
		if (showMenu && event.key === 'Escape' && !event.defaultPrevented) {
			closeMenu();
		}
	};

	/** Down / Up on the trigger open the menu on its first / last item */
	const handleTriggerKeydown = (event: KeyboardEvent) => {
		if (!hasBoth || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		if (!(event.target as Element | null)?.closest('.toolbar-button')) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			openMenu(event.key === 'ArrowUp' ? 'last' : 'first');
		}
	};

	const handleMenuKeydown = (event: KeyboardEvent) => {
		const items = getMenuItems();
		if (!items.length) return;
		const index = items.indexOf(document.activeElement as HTMLButtonElement);

		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			closeMenu(true);
			return;
		}
		if (event.key === 'Tab') {
			// Close and hand focus to the trigger so the default Tab moves on from there
			closeMenu(true);
			return;
		}
		if (event.altKey || event.ctrlKey || event.metaKey) return;

		let next: number | undefined;
		if (event.key === 'ArrowDown') next = (index + 1) % items.length;
		else if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
		else if (event.key === 'Home') next = 0;
		else if (event.key === 'End') next = items.length - 1;
		else if (event.key.length === 1 && event.key.trim()) {
			// Type-ahead: move to the next item starting with the typed character
			const char = event.key.toLowerCase();
			for (let step = 1; step <= items.length; step++) {
				const candidate = (index + step) % items.length;
				if (items[candidate].textContent?.trim().toLowerCase().startsWith(char)) {
					next = candidate;
					break;
				}
			}
		}

		if (next !== undefined) {
			event.preventDefault();
			event.stopPropagation();
			items[next].focus();
		}
	};

	$effect(() => {
		const wrapper = wrapperElement;
		if (!wrapper) return;
		wrapper.addEventListener('keydown', handleTriggerKeydown);
		return () => wrapper.removeEventListener('keydown', handleTriggerKeydown);
	});
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleWindowKeydown} />

{#if onImageUpload}
	<input
		type="file"
		accept="image/*"
		bind:this={fileInputElement}
		onchange={handleFileSelect}
		style="display: none;"
	/>
{/if}

<div bind:this={wrapperElement} style="position: relative; display: inline-block;">
	<ToolbarButton
		icon={iconPhoto}
		title={hasBoth ? 'Image' : onImagePick ? 'Choose Image' : 'Add Image'}
		active={showMenu}
		expanded={hasBoth ? showMenu : undefined}
		haspopup={hasBoth ? 'menu' : undefined}
		onclick={handleButtonClick}
	/>

	{#if showMenu}
		<div class="image-menu">
			<div class="menu-title" aria-hidden="true">Insert image</div>
			<!-- svelte-ignore a11y_interactive_supports_focus -->
			<div
				class="menu-items"
				id={menuId}
				role="menu"
				aria-label="Insert image"
				bind:this={menuElement}
				onkeydown={handleMenuKeydown}
			>
				<button
					class="menu-item"
					type="button"
					role="menuitem"
					tabindex="-1"
					onclick={openFilePicker}
				>
					Upload from device
				</button>
				<button
					class="menu-item"
					type="button"
					role="menuitem"
					tabindex="-1"
					onclick={openImagePicker}
				>
					Choose existing image
				</button>
			</div>
		</div>
	{/if}
</div>

<style>
	.image-menu {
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

	:global(.dark) .image-menu {
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
	}

	.menu-items {
		display: flex;
		flex-direction: column;
		gap: 2px;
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
		font-family: inherit;
		text-align: left;
		border-radius: var(--ui-radius-sm);
		cursor: pointer;
		transition: background 0.15s ease;
		white-space: nowrap;
	}

	.menu-item:focus-visible {
		outline: solid 0.125rem var(--ui-focus-color);
		outline-offset: -2px;
	}

	.menu-item:hover {
		background: rgba(var(--ui-primary-rgbc), 0.1);
	}

	:global(.dark) .menu-item:hover {
		background: rgba(var(--ui-accent-rgbc), 0.1);
	}
</style>
