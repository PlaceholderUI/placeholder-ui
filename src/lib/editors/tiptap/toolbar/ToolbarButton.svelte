<script lang="ts" module>
	import type { Editor } from '@tiptap/core';
	import { createSubscriber } from 'svelte/reactivity';

	const subscribers = new WeakMap<Editor, () => void>();

	/**
	 * Returns `editor` and makes the calling template expression or effect re-run after every
	 * editor transaction, so state read from it (`isActive`, `can()`) stays current. Needed
	 * because the editor object itself never changes, so a prop holding it never updates.
	 */
	export function trackEditor(editor: Editor): Editor {
		let subscribe = subscribers.get(editor);
		if (!subscribe) {
			subscribe = createSubscriber((update) => {
				editor.on('transaction', update);
				return () => editor.off('transaction', update);
			});
			subscribers.set(editor, subscribe);
		}
		subscribe();
		return editor;
	}
</script>

<script lang="ts">
	import { Icon } from '#lib/icon/index.js';

	interface Props {
		/** Raw SVG string for the button's icon (decorative; the name comes from `title`) */
		icon: string;
		/** Accessible name and tooltip of the button */
		title: string;
		/**
		 * Highlights the button (styling only). Use `pressed` for an on/off toggle and
		 * `expanded` for a popup trigger so assistive technology hears the state too.
		 */
		active?: boolean;
		/** Disables the button */
		disabled?: boolean;
		/**
		 * On/off state of a toggle button (rendered as `aria-pressed`; also highlights the button).
		 * Leave undefined for buttons that are not toggles.
		 */
		pressed?: boolean;
		/** Whether the popup this button controls is open (rendered as `aria-expanded`) */
		expanded?: boolean;
		/** Type of popup this button opens (rendered as `aria-haspopup`) */
		haspopup?: 'menu' | 'dialog' | 'listbox' | 'true';
		/** Optional tabindex, e.g. for a roving tabindex set by the toolbar. Default: in the Tab order */
		tabindex?: number;
		/** Called when the button is pressed */
		onclick: () => void;
	}

	let {
		icon,
		title,
		active = false,
		disabled = false,
		pressed,
		expanded,
		haspopup,
		tabindex,
		onclick
	}: Props = $props();
</script>

<button
	class={['toolbar-button', { active: active || pressed }]}
	type="button"
	{tabindex}
	{onclick}
	{disabled}
	{title}
	aria-label={title}
	aria-pressed={pressed}
	aria-expanded={expanded}
	aria-haspopup={haspopup}
>
	<!-- Decorative: Icon is aria-hidden when it has no label; the name comes from aria-label -->
	<Icon svg={icon} size="20" />
</button>

<style>
	.toolbar-button {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2rem;
		height: 1.75rem;
		padding: 0;
		border: none;
		background: transparent;
		color: var(--text-color);
		border-radius: var(--ui-radius-sm);
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.toolbar-button:hover:not(:disabled) {
		background: rgba(var(--ui-primary-rgbc), 0.1);
		color: var(--ui-primary-text-color);
	}

	:global(.dark) .toolbar-button:hover:not(:disabled) {
		background: rgba(var(--ui-accent-rgbc), 0.1);
		color: var(--ui-accent);
	}

	.toolbar-button:active:not(:disabled) {
		background: rgba(var(--ui-primary-rgbc), 0.15);
	}

	:global(.dark) .toolbar-button:active:not(:disabled) {
		background: rgba(var(--ui-accent-rgbc), 0.15);
	}

	.toolbar-button.active {
		background: var(--ui-primary);
		color: var(--ui-primary-contrast-color);
	}

	.toolbar-button.active:hover {
		background: var(--ui-primary-hover-color);
	}

	.toolbar-button:focus-visible {
		outline: solid 0.125rem var(--ui-focus-color);
		outline-offset: 1px;
	}

	.toolbar-button:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.toolbar-button :global(.pui-icon) {
		height: 1.1875rem;
	}
</style>
