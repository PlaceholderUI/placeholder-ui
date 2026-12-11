<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import ToolbarButton, { trackEditor } from './ToolbarButton.svelte';
	import { iconPalette } from '#lib/icon/index.js';

	export interface ColorSwatch {
		/** CSS colour value applied to the text */
		value: string;
		/** Accessible label / tooltip */
		label: string;
	}

	interface Props {
		editor: Editor;
		/**
		 * Swatches shown under "Brand Colors". Defaults to the library's `--ui-*`
		 * tokens, so they follow whatever theme is applied.
		 */
		brandColors?: ColorSwatch[];
	}

	/** Default brand swatches, resolved from the theme tokens at click time. */
	export const defaultBrandColors: ColorSwatch[] = [
		{ value: 'var(--ui-primary)', label: 'Primary' },
		{ value: 'var(--ui-accent)', label: 'Accent' },
		{ value: 'var(--ui-accent-text-color)', label: 'Accent Text' },
		{ value: 'var(--ui-tertiary)', label: 'Tertiary' },
		{ value: 'var(--ui-tertiary-text-color)', label: 'Tertiary Text' }
	];

	let { editor, brandColors = defaultBrandColors }: Props = $props();

	/** Resolve `var(--x)` to a concrete colour so the stored HTML is portable. */
	const resolveColor = (color: string) => {
		const match = color.match(/^var\((--[^,)]+)/);
		if (!match || typeof document === 'undefined') return color;
		const resolved = getComputedStyle(document.documentElement).getPropertyValue(match[1]).trim();
		if (!resolved) return color;
		// Tokens such as `--ui-primary` are themselves `rgb(var(--ui-primary-rgb))`
		const nested = resolved.match(/^rgb\(var\((--[^)]+)\)\)$/);
		if (nested) {
			const triplet = getComputedStyle(document.documentElement).getPropertyValue(nested[1]).trim();
			return triplet ? `rgb(${triplet})` : color;
		}
		return resolved;
	};

	const commonColors: ColorSwatch[] = [
		{ value: '#000000', label: 'Black' },
		{ value: '#495057', label: 'Gray' },
		{ value: '#fa5252', label: 'Red' },
		{ value: '#ff922b', label: 'Orange' },
		{ value: '#fcc419', label: 'Yellow' },
		{ value: '#51cf66', label: 'Green' },
		{ value: '#22b8cf', label: 'Cyan' },
		{ value: '#228be6', label: 'Blue' },
		{ value: '#9775fa', label: 'Purple' },
		{ value: '#f06595', label: 'Pink' }
	];

	const uid = $props.id();

	let showColorPicker = $state(false);
	let wrapperElement: HTMLDivElement | undefined = $state();
	let colorPickerElement: HTMLDivElement | undefined = $state();
	let selectedColor = $state('#000000');

	/** Normalise a colour string so `#FA5252` and `rgb(1, 2, 3)` / `rgb(1,2,3)` compare equal */
	const normalizeColor = (color: string | undefined) =>
		(color ?? '').replace(/\s+/g, '').toLowerCase();

	/** Text colour of the current selection, kept in sync with the editor */
	const currentColor = $derived.by(() => {
		if (!showColorPicker) return '';
		return normalizeColor(trackEditor(editor).getAttributes('textStyle')?.color);
	});

	const isCurrent = (color: string) =>
		currentColor !== '' && normalizeColor(resolveColor(color)) === currentColor;

	const getTrigger = () =>
		wrapperElement?.querySelector<HTMLButtonElement>(':scope > .toolbar-button') ?? undefined;

	const closeColorPicker = (returnFocus: boolean) => {
		showColorPicker = false;
		if (returnFocus) getTrigger()?.focus();
	};

	const toggleColorPicker = () => {
		const currentColor = editor.getAttributes('textStyle')?.color;
		if (currentColor) {
			selectedColor = currentColor;
		}
		showColorPicker = !showColorPicker;
	};

	/**
	 * Applies a colour. A mouse click returns focus to the editor as before; a keyboard
	 * activation (click with `detail === 0`) keeps focus on the swatch so the picker stays usable.
	 */
	const applyColor = (color: string, event?: MouseEvent) => {
		const resolved = resolveColor(color);
		const keepFocus = event !== undefined && event.detail === 0;
		const chain = editor.chain();
		(keepFocus ? chain : chain.focus()).setColor(resolved).run();
		selectedColor = resolved;
	};

	// Move focus into the picker when it opens
	$effect(() => {
		if (showColorPicker && colorPickerElement) {
			colorPickerElement.querySelector<HTMLButtonElement>('.color-preset')?.focus();
		}
	});

	// Close on a pointer press outside the button and picker
	$effect(() => {
		if (!showColorPicker) return;
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target as Node | null;
			if (target && wrapperElement?.contains(target)) return;
			closeColorPicker(false);
		};
		document.addEventListener('pointerdown', onPointerDown, true);
		return () => document.removeEventListener('pointerdown', onPointerDown, true);
	});

	const onKeydown = (event: KeyboardEvent) => {
		if (!showColorPicker || event.key !== 'Escape' || event.defaultPrevented) return;
		event.preventDefault();
		event.stopPropagation();
		closeColorPicker(true);
	};

	const removeColor = () => {
		editor.chain().focus().unsetColor().run();
		showColorPicker = false;
	};
</script>

{#snippet swatchButton(swatch: ColorSwatch)}
	<button
		type="button"
		class="color-preset"
		style="background: {swatch.value}"
		onclick={(e) => applyColor(swatch.value, e)}
		title={swatch.label}
		aria-label={swatch.label}
		aria-pressed={isCurrent(swatch.value)}
	></button>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	style="position: relative; display: inline-block;"
	bind:this={wrapperElement}
	onkeydown={onKeydown}
>
	<ToolbarButton
		icon={iconPalette}
		title="Text Color"
		active={showColorPicker}
		expanded={showColorPicker}
		haspopup="dialog"
		onclick={toggleColorPicker}
	/>

	{#if showColorPicker}
		<div
			class="color-picker-dropdown"
			role="dialog"
			aria-label="Text Color"
			bind:this={colorPickerElement}
		>
			<!-- Brand Colors Section -->
			<div class="color-section-title" id="{uid}-brand">Brand Colors</div>
			<div class="color-preset-grid" role="group" aria-labelledby="{uid}-brand">
				{#each brandColors as swatch}
					{@render swatchButton(swatch)}
				{/each}
			</div>

			<!-- Common Colors Section -->
			<div class="color-section-title" id="{uid}-common">Common Colors</div>
			<div class="color-preset-grid" role="group" aria-labelledby="{uid}-common">
				{#each commonColors as swatch}
					{@render swatchButton(swatch)}
				{/each}
			</div>
			<div class="color-input-row">
				<input
					type="color"
					bind:value={selectedColor}
					oninput={(e) => applyColor((e.target as HTMLInputElement).value)}
					class="color-input"
					title="Custom Color"
				/>
				<button
					type="button"
					onclick={removeColor}
					class="color-remove-button"
					title="Remove Color"
				>
					Clear
				</button>
			</div>
		</div>
	{/if}
</div>

<style>
	.color-picker-dropdown {
		position: absolute;
		top: 100%;
		left: 0;
		margin-top: 0.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.75rem;
		background: var(--paper-body-bg);
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
		z-index: 1000;
		min-width: 15rem;
	}

	.color-section-title {
		font-size: 0.6875rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		margin-top: 0.25rem;
		margin-bottom: 0.25rem;
	}

	.color-section-title:first-child {
		margin-top: 0;
	}

	:global(.dark) .color-picker-dropdown {
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
	}

	.color-preset-grid {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 0.5rem;
	}

	.color-preset {
		width: 2rem;
		height: 2rem;
		border: 2px solid var(--border-color);
		border-radius: var(--ui-radius-sm);
		cursor: pointer;
		transition: all 0.15s ease;
		padding: 0;
	}

	.color-preset:hover {
		border-color: var(--ui-primary);
		transform: scale(1.1);
	}

	:global(.dark) .color-preset:hover {
		border-color: var(--ui-accent);
	}

	.color-input-row {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		padding-top: 0.5rem;
		border-top: 1px solid var(--border-color);
	}

	.color-input {
		flex: 1;
		height: 2.25rem;
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius-sm);
		cursor: pointer;
		padding: 2px;
		background: var(--paper-body-bg);
	}

	.color-input::-webkit-color-swatch-wrapper {
		padding: 2px;
	}

	.color-input::-webkit-color-swatch {
		border: none;
		border-radius: 2px;
	}

	.color-remove-button {
		padding: 0.375rem 0.75rem;
		border: none;
		background: var(--ui-tertiary);
		color: var(--ui-tertiary-contrast-color);
		border-radius: var(--ui-radius-sm);
		cursor: pointer;
		font-size: 0.8125rem;
		font-weight: 500;
		transition: background 0.15s ease;
		white-space: nowrap;
	}

	.color-remove-button:hover {
		background: var(--ui-tertiary-hover-color);
	}

	:global(.dark) .color-remove-button {
		background: var(--ui-accent);
		color: var(--ui-accent-contrast-color);
	}

	:global(.dark) .color-remove-button:hover {
		background: var(--ui-accent-hover-color);
	}
</style>
