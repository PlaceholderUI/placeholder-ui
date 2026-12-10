<!-- Popover: a floating panel opened from a trigger. The trigger is the default Button (`label`),
     a wrapped `button` snippet, or the app's own element via the `anchor` snippet. -->
<script lang="ts" module>
	import type { Attachment } from 'svelte/attachments';

	/**
	 * Attributes for an app-rendered trigger, passed to the `anchor` snippet. Spread them onto
	 * the element that opens the popover: `<Button {...props}>Open</Button>`.
	 */
	export interface PopoverAnchorProps {
		/** Whether the popover is open */
		'aria-expanded': boolean;
		/** Id of the popover panel while it is open */
		'aria-controls': string | undefined;
		/** `dialog` for click popovers; hover popovers carry no popup role */
		'aria-haspopup': 'dialog' | undefined;
		/** Toggles a click popover */
		onclick: (event: MouseEvent) => void;
		/** ArrowDown opens a click popover and moves focus into it */
		onkeydown: (event: KeyboardEvent) => void;
		/** Starts the hover delay for hover popovers */
		onmouseenter: (event: MouseEvent) => void;
		/** Ends hover for hover popovers */
		onmouseleave: (event: MouseEvent) => void;
		/** Attachment that registers the element as the trigger (position anchor and focus target) */
		[key: symbol]: Attachment<HTMLElement>;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { createAttachmentKey } from 'svelte/attachments';
	import Button from './Button.svelte';
	import { floating } from '#lib/util/Floating.js';
	import { dismissable, focusReturn } from '#lib/util/Popup.js';

	type PopoverPosition = 'top' | 'bottom' | 'left' | 'right';
	type PopoverTrigger = 'click' | 'hover';

	export interface PopoverProps {
		/** Whether the popover is visible (bindable) */
		show?: boolean;
		/** Text label for the default trigger button */
		label?: string | undefined;
		/** Position of the popover relative to trigger */
		position?: PopoverPosition;
		/** Additional CSS classes */
		class?: string;
		/** Custom width for the popover content */
		cssWidth?: string;
		/** Custom trigger button content (wrapped in a plain `<button>` by the popover) */
		button?: Snippet;
		/**
		 * Render your own trigger. Receives `PopoverAnchorProps` to spread onto it; the popover
		 * adds no wrapping button. Takes precedence over `button` and `label`.
		 */
		anchor?: Snippet<[PopoverAnchorProps]>;
		/** Popover content */
		children?: Snippet;
		/** How to trigger the popover */
		trigger?: PopoverTrigger;
		/** Delay before showing on hover (ms) */
		hoverDelay?: number;
		/**
		 * Move focus into the content when a click popover opens, and back to the trigger when it
		 * closes. Default true. Hover popovers never take focus.
		 */
		focusContent?: boolean;
		/** Accessible name for the popover panel (click popovers are exposed as a dialog) */
		ariaLabel?: string;
		/** Fires when the popover closes by Escape, outside press or focus leaving it */
		onClose?: () => void;
	}

	let {
		show = $bindable(false),
		label,
		position = 'bottom',
		class: classes = '',
		cssWidth = 'auto',
		button,
		anchor,
		children,
		trigger = 'click',
		hoverDelay = 1000,
		focusContent = true,
		ariaLabel,
		onClose
	}: PopoverProps = $props();

	const uid = $props.id();
	const panelId = `popover-${uid}`;

	let popoverElement: HTMLElement | undefined = $state(undefined);
	let triggerElement: HTMLElement | undefined = $state(undefined);
	/** Set by the attachment in `anchorProps`; the wrapper's first child is the fallback. */
	let anchorElement: HTMLElement | undefined = $state(undefined);
	let anchorWrapper: HTMLElement | undefined = $state(undefined);
	let contentElement: HTMLElement | undefined = $state(undefined);
	let hoverTimeout: ReturnType<typeof setTimeout> | null = null;
	let isHovering = false;

	let isClick = $derived(trigger === 'click');

	function resolveTrigger(): HTMLElement | undefined {
		if (anchor) {
			return anchorElement ?? (anchorWrapper?.firstElementChild as HTMLElement | null) ?? undefined;
		}
		return triggerElement;
	}

	/** The trigger itself when it can take focus, else the first focusable element inside it. */
	function focusTarget(): HTMLElement | undefined {
		const el = resolveTrigger();
		if (!el || el.tabIndex >= 0) return el;
		return el.querySelector<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])') ?? el;
	}

	function close() {
		if (!show) return;
		show = false;
		onClose?.();
	}

	function handleMouseEnter() {
		if (trigger === 'hover') {
			isHovering = true;
			hoverTimeout = setTimeout(() => {
				if (isHovering) {
					show = true;
				}
			}, hoverDelay);
		}
	}

	function handleMouseLeave() {
		if (trigger === 'hover') {
			isHovering = false;
			if (hoverTimeout) {
				clearTimeout(hoverTimeout);
				hoverTimeout = null;
			}
			// Add a small delay before closing to prevent flickering when moving to content
			setTimeout(() => {
				if (!isHovering) {
					show = false;
				}
			}, 100);
		}
	}

	function handleClick() {
		if (isClick) {
			show = !show;
		}
	}

	function handleTriggerKeydown(event: KeyboardEvent) {
		if (isClick && event.key === 'ArrowDown' && !show) {
			event.preventDefault();
			show = true;
		}
	}

	function handleContentMouseEnter() {
		if (trigger === 'hover') {
			isHovering = true;
		}
	}

	function handleContentMouseLeave() {
		if (trigger === 'hover') {
			isHovering = false;
			setTimeout(() => {
				if (!isHovering) {
					show = false;
				}
			}, 100);
		}
	}

	// A click popover is non-modal: when Tab moves focus out of it (and not back to its
	// trigger), it closes. A press on a non-focusable spot has no relatedTarget and is left to
	// the outside-press handling.
	function handleContentFocusOut(event: FocusEvent) {
		if (!isClick) return;
		const next = event.relatedTarget as Node | null;
		if (!next || contentElement?.contains(next) || resolveTrigger()?.contains(next)) return;
		close();
	}

	// Drop a pending hover timer if the component is destroyed mid-hover.
	$effect(() => {
		return () => {
			if (hoverTimeout) clearTimeout(hoverTimeout);
		};
	});

	const registerAnchor: Attachment<HTMLElement> = (node) => {
		anchorElement = node;
		return () => {
			if (anchorElement === node) anchorElement = undefined;
		};
	};

	const anchorKey = createAttachmentKey();

	let ariaProps = $derived({
		'aria-expanded': show,
		'aria-controls': show ? panelId : undefined,
		'aria-haspopup': isClick ? ('dialog' as const) : undefined
	});

	let anchorProps: PopoverAnchorProps = $derived({
		...ariaProps,
		onclick: handleClick,
		onkeydown: handleTriggerKeydown,
		onmouseenter: handleMouseEnter,
		onmouseleave: handleMouseLeave,
		[anchorKey]: registerAnchor
	});
</script>

<div class="d-flex">
	<div class="popover {classes}" bind:this={popoverElement}>
		{#if anchor}
			<span class="popover-anchor" bind:this={anchorWrapper}>
				{@render anchor(anchorProps)}
			</span>
		{:else if button}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<!-- svelte-ignore a11y_mouse_events_have_key_events -->
			<button
				type="button"
				bind:this={triggerElement}
				{...ariaProps}
				onclick={handleClick}
				onkeydown={handleTriggerKeydown}
				onmouseenter={handleMouseEnter}
				onmouseleave={handleMouseLeave}
			>
				{@render button?.()}
			</button>
		{:else}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<!-- svelte-ignore a11y_mouse_events_have_key_events -->
			<div
				bind:this={triggerElement}
				onmouseenter={handleMouseEnter}
				onmouseleave={handleMouseLeave}
				onkeydown={handleTriggerKeydown}
			>
				<Button onclick={handleClick} {...ariaProps}>
					{label}
				</Button>
			</div>
		{/if}
		{#if show}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<!-- svelte-ignore a11y_mouse_events_have_key_events -->
			<!-- Rendered in the top layer so a scrolling Dialog body cannot clip it.
			     data-placement (set by use:floating, after any flip) drives the arrow. -->
			<div
				id={panelId}
				class="popover-content"
				role={isClick ? 'dialog' : undefined}
				aria-label={isClick ? (ariaLabel ?? label) : undefined}
				data-placement={position}
				bind:this={contentElement}
				use:floating={{ anchor: resolveTrigger, placement: position, offset: 6 }}
				use:dismissable={{ onDismiss: close, ignore: () => [popoverElement] }}
				use:focusReturn={{
					returnTo: focusTarget,
					initialFocus: isClick && focusContent
				}}
				onclick={(e) => e.stopPropagation()}
				onfocusout={handleContentFocusOut}
				onmouseenter={handleContentMouseEnter}
				onmouseleave={handleContentMouseLeave}
				style="width: {cssWidth}"
			>
				{@render children?.()}
			</div>
		{/if}
	</div>
</div>

<style>
	.popover {
		position: relative;
	}

	/* The app's trigger lays out as if unwrapped */
	.popover-anchor {
		display: contents;
	}

	/* Position and top-layer promotion come from use:floating */
	.popover-content {
		display: block;
		background-color: var(--paper-body-bg);
		border: 1px solid var(--border-color);
		min-width: 10rem;
		box-shadow: 0 8px 16px rgba(0, 0, 0, 0.2);
		z-index: 1000;
		border-radius: var(--ui-radius);
	}

	/* Focused only as a fallback when the content has nothing focusable */
	.popover-content:focus {
		outline: none;
	}

	/* Arrow indicators for each resolved placement */
	.popover-content::before {
		content: '';
		position: absolute;
		border: 6px solid transparent;
	}

	.popover-content[data-placement='bottom']::before {
		top: -12px;
		left: 50%;
		transform: translateX(-50%);
		border-bottom-color: var(--border-color);
	}

	.popover-content[data-placement='top']::before {
		bottom: -12px;
		left: 50%;
		transform: translateX(-50%);
		border-top-color: var(--border-color);
	}

	.popover-content[data-placement='right']::before {
		top: 50%;
		left: -12px;
		transform: translateY(-50%);
		border-right-color: var(--border-color);
	}

	.popover-content[data-placement='left']::before {
		top: 50%;
		right: -12px;
		transform: translateY(-50%);
		border-left-color: var(--border-color);
	}

	/* clear all button styles */
	.popover button {
		background: none;
		border: none;
		color: inherit;
		cursor: pointer;
		padding: 0;
		font: inherit;
	}
</style>
