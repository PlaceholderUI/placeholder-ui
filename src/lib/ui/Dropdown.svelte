<!-- drop down component that displays a button, when clicked on the children expand -->
<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import Button from './Button.svelte';
	import type { ButtonVariant } from './ButtonVariant.js';
	import type { Hyperlink } from '#lib/models/Hyperlink.js';
	import LinkCollection from '#lib/display/LinkCollection.svelte';
	import { iconChevronDown } from '#lib/icon/index.js';
	import { floating } from '#lib/util/Floating.js';
	import { clickOutside } from '#lib/util/ClickOutside.js';
	import { dismissable } from '#lib/util/Popup.js';

	export interface DropdownProps {
		/** Whether the dropdown is expanded (bindable) */
		show?: boolean;
		/** Text label for the trigger button */
		label: string | undefined;
		/** Visual style variant of the trigger button */
		variant?: ButtonVariant;
		/** SVG icon for the trigger button */
		buttonSvg?: string | undefined;
		/** Navigation links to display (flat array or grouped arrays) */
		links?: Hyperlink[] | Hyperlink[][];
		/** Additional CSS classes */
		class?: string;
		/** Horizontal alignment of dropdown content relative to button */
		alignToButton?: 'left' | 'right';
		/**
		 * Accessible name for the trigger button. Use it when `label` is empty (an icon-only
		 * trigger), or to give the button a more specific name than its visible text
		 */
		ariaLabel?: string;
	}

	let {
		show = $bindable(false),
		label,
		variant = 'primary',
		buttonSvg = iconChevronDown,
		links = [],
		class: classes = '',
		alignToButton = 'left',
		ariaLabel = undefined
	}: DropdownProps = $props();

	const uid = $props.id();
	const contentId = `${uid}-content`;

	let triggerElement: HTMLElement | undefined = $state(undefined);
	let buttonElement: HTMLButtonElement | HTMLAnchorElement | undefined = $state(undefined);

	// Set when an outside click closes the menu, so focus stays where that click left it
	let closedByOutsideClick = false;

	function closeFromOutside() {
		if (!show) return;
		closedByOutsideClick = true;
		show = false;
	}

	/**
	 * When the menu closes (Escape, the trigger, or `show` set to false by the app) while focus
	 * was inside it, focus would drop to <body> as the links are removed. Hand it back to the
	 * trigger instead. Focus that has moved elsewhere is left alone.
	 */
	function returnFocusOnClose(node: HTMLElement) {
		closedByOutsideClick = false;
		return {
			destroy() {
				const active = document.activeElement;
				const lost = !active || active === document.body || node.contains(active);
				if (lost && !closedByOutsideClick && buttonElement?.isConnected) {
					buttonElement.focus({ preventScroll: true });
				}
				closedByOutsideClick = false;
			}
		};
	}
</script>

<!-- The floating content is still a DOM descendant of this wrapper (only its rendering
     moves to the top layer), so a contains() check covers both the button and the menu.
     It is a disclosure: the trigger reports aria-expanded, and the links follow it in Tab order -->
<div
	class="dropdown {classes} {alignToButton}"
	bind:this={triggerElement}
	{@attach fromAction(clickOutside, () => closeFromOutside)}
>
	<Button
		class="ps-2"
		{variant}
		svg={buttonSvg}
		{ariaLabel}
		aria-expanded={show}
		aria-controls={show ? contentId : undefined}
		bind:element={buttonElement}
		onclick={() => (show = !show)}
	>
		{label}
	</Button>
	{#if show}
		<!-- Rendered in the top layer so a scrolling Dialog body cannot clip it -->
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			id={contentId}
			class="dropdown-content"
			{@attach fromAction(dismissable, () => ({ onDismiss: () => (show = false), outside: false }))}
			{@attach fromAction(returnFocusOnClose)}
			{@attach fromAction(
				floating,
				() =>
					({
						anchor: () => triggerElement,
						placement: alignToButton === 'right' ? 'bottom-end' : 'bottom-start'
					}) as const
			)}
			onclick={(e) => e.stopPropagation()}
		>
			{#if links.length > 0 && Array.isArray(links[0])}
				{#each links as group}
					<div class="dropdown-group">
						<LinkCollection links={group as Hyperlink[]} noOutsideBorder noSeperator />
					</div>
				{/each}
			{:else if links.length > 0}
				<LinkCollection links={links as Hyperlink[]} noOutsideBorder noSeperator />
			{/if}
		</div>
	{/if}
</div>

<style>
	.dropdown {
		position: relative;
	}

	/* Position and top-layer promotion come from the floating attachment */
	.dropdown-content {
		background-color: var(--paper-body-bg);
		min-width: 10rem;
		box-shadow: 0 8px 16px rgba(0, 0, 0, 0.2);
		z-index: 1000;
		border-radius: var(--ui-radius);
		overflow: hidden;
		border: 1px solid var(--border-color);
	}

	.dropdown-group {
		display: flex;
		flex-direction: column;
	}

	.dropdown-group:not(:last-child) {
		border-bottom: 1px solid var(--border-color);
	}

	.dropdown-content :global(a) {
		display: block;
		padding: 0.5rem 0.75rem;
		text-decoration: none;
		color: var(--ui-primary-text-color);
		transition: background-color 0.2s ease;
	}

	.dropdown-content :global(a:hover) {
		background-color: var(--border-color);
	}

	:global(.dark) {
		.dropdown-content :global(a) {
			color: var(--ui-accent);
		}
	}
</style>
