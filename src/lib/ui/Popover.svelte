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
		/**
		 * ArrowDown opens the popover (a click popover also moves focus into it). Hover popovers
		 * reopen this way after Escape closed them
		 */
		onkeydown: (event: KeyboardEvent) => void;
		/** Starts the hover delay for hover popovers */
		onmouseenter: (event: MouseEvent) => void;
		/** Ends hover for hover popovers */
		onmouseleave: (event: MouseEvent) => void;
		/** Opens a hover popover when the trigger gets keyboard focus */
		onfocusin: (event: FocusEvent) => void;
		/** Closes a hover popover when focus leaves the trigger, unless it moves into the popover */
		onfocusout: (event: FocusEvent) => void;
		/**
		 * Attachment that registers the element as the trigger (position anchor and focus target).
		 * It gives the element an id when it has none, so a click popover without `ariaLabel` is
		 * named by its trigger (`aria-labelledby`)
		 */
		[key: symbol]: Attachment<HTMLElement>;
	}
</script>

<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import type { Snippet } from 'svelte';
	import { createAttachmentKey } from 'svelte/attachments';
	import Button from './Button.svelte';
	import { floating, type FloatingPadding, type FloatingPlacement } from '#lib/util/Floating.js';
	import { dismissable, focusReturn, type PopupDismissReason } from '#lib/util/Popup.js';

	type PopoverTrigger = 'click' | 'hover';

	export interface PopoverProps {
		/** Whether the popover is visible (bindable) */
		show?: boolean;
		/** Text label for the default trigger button */
		label?: string | undefined;
		/**
		 * Position of the popover relative to the trigger: a side (`bottom`, centred on the
		 * trigger) or a side aligned to one of the trigger's edges (`bottom-end`). It flips to the
		 * opposite side when there is no room. Default `bottom`
		 */
		position?: FloatingPlacement;
		/**
		 * Minimum distance in px from the viewport edges: a number, per-side insets
		 * (`{ top: 64 }` below a sticky header) or a function returning either. Default 8
		 */
		viewportPadding?: FloatingPadding;
		/** Show the arrow pointing at the trigger. Default true */
		arrow?: boolean;
		/**
		 * Additional CSS classes on the wrapper around the trigger. Not used with
		 * `wrapper={false}`; style the panel with `contentClass`
		 */
		class?: string;
		/**
		 * Additional CSS classes on the popover panel. Its look can also be set with the
		 * `--popover-min-width`, `--popover-shadow` and `--popover-padding` custom properties
		 */
		contentClass?: string;
		/** Custom width for the popover content */
		cssWidth?: string;
		/** Custom trigger button content (wrapped in a plain `<button>` by the popover) */
		button?: Snippet;
		/**
		 * Render your own trigger. Receives `PopoverAnchorProps` to spread onto it; the popover
		 * adds no wrapping button. Takes precedence over `button` and `label`.
		 */
		anchor?: Snippet<[PopoverAnchorProps]>;
		/**
		 * With `anchor`: set to false to render no wrapper elements around the trigger, so it
		 * lays out exactly where the snippet puts it (a toolbar, for instance). `class` is then not
		 * used. Default true: the trigger sits inside `div.d-flex > div.popover`. Ignored without
		 * `anchor`
		 */
		wrapper?: boolean;
		/** Popover content */
		children?: Snippet;
		/** How to trigger the popover */
		trigger?: PopoverTrigger;
		/**
		 * Delay before showing on mouse hover (ms). Keyboard focus on the trigger opens a hover
		 * popover at once
		 */
		hoverDelay?: number;
		/**
		 * Move focus into the content when a click popover opens, and back to the trigger when it
		 * closes. Default true. Hover popovers never take focus.
		 */
		focusContent?: boolean;
		/**
		 * Accessible name for the popover panel (click popovers are exposed as a dialog). Without
		 * it the dialog is named by its trigger
		 */
		ariaLabel?: string;
		/** Fires when the popover closes by Escape, outside press or focus leaving it */
		onClose?: () => void;
	}

	let {
		show = $bindable(false),
		label,
		position = 'bottom',
		viewportPadding,
		arrow = true,
		class: classes = '',
		contentClass = '',
		cssWidth = 'auto',
		button,
		anchor,
		wrapper = true,
		children,
		trigger = 'click',
		hoverDelay = 1000,
		focusContent = true,
		ariaLabel,
		onClose
	}: PopoverProps = $props();

	const uid = $props.id();
	const panelId = `popover-${uid}`;
	/** Id of the built-in trigger button, and of an anchor element that has no id of its own */
	const triggerId = `popover-${uid}-trigger`;

	let popoverElement: HTMLElement | undefined = $state(undefined);
	let triggerElement: HTMLElement | undefined = $state(undefined);
	/** Set by the attachment in `anchorProps`; the wrapper's first child is the fallback. */
	let anchorElement: HTMLElement | undefined = $state(undefined);
	let anchorWrapper: HTMLElement | undefined = $state(undefined);
	let contentElement: HTMLElement | undefined = $state(undefined);
	let hoverTimeout: ReturnType<typeof setTimeout> | null = null;
	let isHovering = false;
	/**
	 * Set when Escape closes a hover popover, so focus coming back to (or staying on) the
	 * trigger does not reopen it. Cleared when focus leaves the trigger or the popover reopens.
	 */
	let suppressFocusOpen = false;
	/** When the popover last closed: focus handed back to the trigger then must not reopen it */
	let closedAt = -Infinity;
	let wasShown = false;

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
				if (!isHovering && !focusKeepsOpen()) {
					show = false;
				}
			}, 100);
		}
	}

	/**
	 * A hover popover stays open while keyboard focus is on its trigger or anywhere inside it,
	 * so moving the mouse away does not pull it from under a keyboard user.
	 */
	function focusKeepsOpen(): boolean {
		const active = document.activeElement;
		if (!active) return false;
		if (contentElement?.contains(active)) return true;
		return !suppressFocusOpen && !!resolveTrigger()?.contains(active) && isFocusVisible(active);
	}

	function isFocusVisible(el: Element): boolean {
		try {
			return el.matches(':focus-visible');
		} catch {
			return true;
		}
	}

	function openFromFocus() {
		if (hoverTimeout) {
			clearTimeout(hoverTimeout);
			hoverTimeout = null;
		}
		suppressFocusOpen = false;
		show = true;
	}

	// Hover popovers also open for keyboard users: when the trigger receives keyboard focus
	// (`:focus-visible`, so a mouse click on the trigger keeps the hover delay). Focus handed
	// back to the trigger as the popover closes does not reopen it.
	function handleTriggerFocusIn(event: FocusEvent) {
		if (trigger !== 'hover' || show || suppressFocusOpen) return;
		if (performance.now() - closedAt < 100) return;
		const target = event.target as Element | null;
		if (!target || !isFocusVisible(target)) return;
		openFromFocus();
	}

	// Focus leaving the trigger closes a hover popover unless it moves into the popover. With
	// no relatedTarget (a press on a non-focusable spot, switching windows) the popover is left
	// to the mouse and outside-press handling.
	function handleTriggerFocusOut(event: FocusEvent) {
		if (trigger !== 'hover') return;
		const next = event.relatedTarget as Node | null;
		if (next && resolveTrigger()?.contains(next)) return;
		suppressFocusOpen = false;
		if (!show || !next || contentElement?.contains(next) || isHovering) return;
		closeAfterFocusMoves();
	}

	/**
	 * Close once focus has landed on its new target. Closing during `focusout` would remove the
	 * panel while `document.activeElement` is still `<body>`, and focusReturn would then pull
	 * focus back to the trigger instead of letting Tab move on.
	 */
	function closeAfterFocusMoves() {
		setTimeout(() => {
			const active = document.activeElement;
			if (active && (contentElement?.contains(active) || resolveTrigger()?.contains(active))) {
				return;
			}
			if (!isClick && isHovering) return;
			close();
		}, 0);
	}

	function handleClick() {
		if (isClick) {
			show = !show;
		}
	}

	function handleTriggerKeydown(event: KeyboardEvent) {
		if (event.key !== 'ArrowDown' || show) return;
		if (isClick) {
			event.preventDefault();
			show = true;
		} else if (trigger === 'hover') {
			// Reopens a hover popover that Escape closed while the trigger kept focus
			event.preventDefault();
			openFromFocus();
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

	// A popover is non-modal: when Tab moves focus out of it (and not back to its trigger), it
	// closes. A press on a non-focusable spot has no relatedTarget and is left to the
	// outside-press handling. A hover popover the mouse is still over stays open.
	function handleContentFocusOut(event: FocusEvent) {
		if (!isClick && isHovering) return;
		const next = event.relatedTarget as Node | null;
		if (!next || contentElement?.contains(next) || resolveTrigger()?.contains(next)) return;
		closeAfterFocusMoves();
	}

	function handleDismiss(reason: PopupDismissReason) {
		// Escape leaves (or puts) focus on the trigger; that must not reopen a hover popover
		if (reason === 'escape' && trigger === 'hover') suppressFocusOpen = true;
		close();
	}

	// Remember when the popover closes. Runs before the DOM update that removes the panel, so
	// it is set before focusReturn hands focus back to the trigger.
	$effect.pre(() => {
		if (wasShown && !show) closedAt = performance.now();
		wasShown = show;
	});

	/** Name of a click popover's dialog: `ariaLabel`, else the trigger (by id), else `label` */
	function dialogLabelledBy(): string | undefined {
		if (!isClick || ariaLabel) return undefined;
		return focusTarget()?.id || undefined;
	}

	// Drop a pending hover timer if the component is destroyed mid-hover.
	$effect(() => {
		return () => {
			if (hoverTimeout) clearTimeout(hoverTimeout);
		};
	});

	const registerAnchor: Attachment<HTMLElement> = (node) => {
		anchorElement = node;
		// The dialog is named by its trigger. Give the trigger an id only when it has none, so an
		// app's own id is never replaced
		const addedId = !node.id;
		if (addedId) node.id = triggerId;
		return () => {
			if (addedId && node.id === triggerId) node.removeAttribute('id');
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
		onfocusin: handleTriggerFocusIn,
		onfocusout: handleTriggerFocusOut,
		[anchorKey]: registerAnchor
	});
</script>

{#snippet panel()}
	{#if show}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<!-- svelte-ignore a11y_mouse_events_have_key_events -->
		<!-- Rendered in the top layer so a scrolling Dialog body cannot clip it.
		     data-placement (set by the floating attachment, after any flip) drives the arrow. -->
		<div
			id={panelId}
			class={[`popover-content ${contentClass}`, { 'no-arrow': !arrow }]}
			role={isClick ? 'dialog' : undefined}
			aria-label={isClick && !dialogLabelledBy() ? (ariaLabel ?? label) : undefined}
			aria-labelledby={dialogLabelledBy()}
			data-placement={position}
			bind:this={contentElement}
			{@attach fromAction(
				floating,
				() =>
					({
						anchor: resolveTrigger,
						placement: position,
						offset: arrow ? 6 : 4,
						padding: viewportPadding
					}) as const
			)}
			{@attach fromAction(dismissable, () => ({
				onDismiss: handleDismiss,
				ignore: () => [anchor && !wrapper ? resolveTrigger() : popoverElement]
			}))}
			{@attach fromAction(focusReturn, () => ({
				returnTo: focusTarget,
				initialFocus: isClick && focusContent
			}))}
			onclick={(e) => e.stopPropagation()}
			onfocusout={handleContentFocusOut}
			onmouseenter={handleContentMouseEnter}
			onmouseleave={handleContentMouseLeave}
			style="width: {cssWidth}"
		>
			{@render children?.()}
		</div>
	{/if}
{/snippet}

{#if anchor && !wrapper}
	<!-- No wrapper: the app's trigger lays out exactly where it is placed. The panel is in the
	     top layer (or position: fixed), so it takes no space beside it. -->
	{@render anchor(anchorProps)}
	{@render panel()}
{:else}
	<div class="d-flex">
		<div class="popover {classes}" bind:this={popoverElement}>
			{#if anchor}
				<span class="popover-anchor" bind:this={anchorWrapper}>
					{@render anchor(anchorProps)}
				</span>
			{:else if button}
				<!-- svelte-ignore a11y_mouse_events_have_key_events -->
				<button
					type="button"
					id={triggerId}
					bind:this={triggerElement}
					{...ariaProps}
					onclick={handleClick}
					onkeydown={handleTriggerKeydown}
					onmouseenter={handleMouseEnter}
					onmouseleave={handleMouseLeave}
					onfocusin={handleTriggerFocusIn}
					onfocusout={handleTriggerFocusOut}
				>
					{@render button?.()}
				</button>
			{:else}
				<!-- The wrapper only listens for events bubbling from the Button inside it -->
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<!-- svelte-ignore a11y_mouse_events_have_key_events -->
				<div
					bind:this={triggerElement}
					onmouseenter={handleMouseEnter}
					onmouseleave={handleMouseLeave}
					onkeydown={handleTriggerKeydown}
					onfocusin={handleTriggerFocusIn}
					onfocusout={handleTriggerFocusOut}
				>
					<Button id={triggerId} onclick={handleClick} {...ariaProps}>
						{label}
					</Button>
				</div>
			{/if}
			{@render panel()}
		</div>
	</div>
{/if}

<style>
	.popover {
		position: relative;
	}

	/* The app's trigger lays out as if unwrapped */
	.popover-anchor {
		display: contents;
	}

	/* Position and top-layer promotion come from the floating attachment */
	.popover-content {
		display: block;
		padding: var(--popover-padding, 0);
		background-color: var(--paper-body-bg);
		border: 1px solid var(--border-color);
		min-width: var(--popover-min-width, 10rem);
		box-shadow: var(--popover-shadow, 0 8px 16px rgba(0, 0, 0, 0.2));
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

	.popover-content.no-arrow::before {
		content: none;
	}

	.popover-content[data-placement^='bottom']::before {
		top: -12px;
		left: 50%;
		transform: translateX(-50%);
		border-bottom-color: var(--border-color);
	}

	.popover-content[data-placement^='top']::before {
		bottom: -12px;
		left: 50%;
		transform: translateX(-50%);
		border-top-color: var(--border-color);
	}

	.popover-content[data-placement^='right']::before {
		top: 50%;
		left: -12px;
		transform: translateY(-50%);
		border-right-color: var(--border-color);
	}

	.popover-content[data-placement^='left']::before {
		top: 50%;
		right: -12px;
		transform: translateY(-50%);
		border-left-color: var(--border-color);
	}

	/* Aligned placements: the arrow sits near the aligned edge, over a typical trigger's centre */
	.popover-content[data-placement='top-start']::before,
	.popover-content[data-placement='bottom-start']::before {
		left: 1rem;
	}

	.popover-content[data-placement='top-end']::before,
	.popover-content[data-placement='bottom-end']::before {
		left: auto;
		right: 1rem;
		transform: translateX(50%);
	}

	.popover-content[data-placement='left-start']::before,
	.popover-content[data-placement='right-start']::before {
		top: 1rem;
	}

	.popover-content[data-placement='left-end']::before,
	.popover-content[data-placement='right-end']::before {
		top: auto;
		bottom: 1rem;
		transform: translateY(50%);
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
