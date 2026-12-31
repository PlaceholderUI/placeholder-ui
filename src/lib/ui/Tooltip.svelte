<script lang="ts" module>
	/**
	 * Shared across every Tooltip so moving between triggers feels like one tooltip: once any
	 * tooltip has been on screen, another opened within this window skips its `delay`.
	 */
	const WARM_WINDOW_MS = 400;
	/** Tooltips currently on screen. */
	let openCount = 0;
	/** `performance.now()` when the last tooltip closed. */
	let lastClosedAt = -Infinity;

	function isWarm(): boolean {
		return openCount > 0 || performance.now() - lastClosedAt < WARM_WINDOW_MS;
	}

	/** Hold a touch this long on an interactive control to show its tooltip. */
	const LONG_PRESS_MS = 500;
	/** Grace period (ms) for moving the mouse from the trigger onto the tooltip, or back. */
	const HOVER_GRACE_MS = 100;
	/** A touch that moves further than this (px) is a scroll or drag, not a press. */
	const MOVE_TOLERANCE = 8;
	/** A tooltip opened by touch hides itself after this long. */
	const TOUCH_HIDE_MS = 4000;
	/** Focus this soon after a touch is the tap's own focus, not keyboard navigation. */
	const TOUCH_FOCUS_MS = 800;

	/** Controls a tap activates; on these a touch has to be a long-press to show the tooltip. */
	const INTERACTIVE =
		'a[href], button, input, select, textarea, label, summary, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="radio"], [role="tab"], [role="slider"], [role="menuitem"], [role="option"]';
	/** Elements that can carry the tooltip's `aria-describedby`. */
	const DESCRIBABLE =
		'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]:not([contenteditable="false"])';

	function addToken(el: Element, attr: string, token: string) {
		const tokens = (el.getAttribute(attr) ?? '').split(/\s+/).filter(Boolean);
		if (!tokens.includes(token)) el.setAttribute(attr, [...tokens, token].join(' '));
	}

	function removeToken(el: Element, attr: string, token: string) {
		const tokens = (el.getAttribute(attr) ?? '').split(/\s+/).filter((t) => t && t !== token);
		if (tokens.length) el.setAttribute(attr, tokens.join(' '));
		else el.removeAttribute(attr);
	}
</script>

<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import type { Snippet } from 'svelte';
	import { fade } from 'svelte/transition';
	import { findFixedContainingBlock, supportsPopover, topLayer } from '#lib/util/Floating.js';

	export type TooltipLocation =
		| 'top'
		| 'right'
		| 'bottom'
		| 'left'
		| 'top-start'
		| 'top-end'
		| 'right-start'
		| 'right-end'
		| 'bottom-start'
		| 'bottom-end'
		| 'left-start'
		| 'left-end';

	type Side = 'top' | 'right' | 'bottom' | 'left';

	export interface TooltipProps {
		/** The element to attach the tooltip to */
		children: Snippet;
		/** Rich content using a Svelte snippet */
		tooltipContent?: Snippet;
		/** Simple text content (alternative to snippet) */
		text?: string;
		/** HTML content (use with caution - sanitize user input) */
		html?: string;
		/** Preferred tooltip position */
		location?: TooltipLocation;
		/** Maximum width of tooltip */
		maxWidth?: string;
		/** Offset distance from target element (px) */
		offsetDistance?: number;
		/** Show arrow pointing to target */
		showArrow?: boolean;
		/**
		 * Delay before showing on hover (ms). Skipped when another tooltip was open within the
		 * last 400ms, so moving along a row of tooltips doesn't wait on each one.
		 */
		delay?: number;
		/** Callback when tooltip opens/closes */
		onOpen?: (open: boolean) => void;
		/** Disable the tooltip */
		disabled?: boolean;
		/**
		 * Link the tooltip to the trigger's focusable element with `aria-describedby`, so screen
		 * readers announce it with the control. Turn off when the tooltip text is already the
		 * control's accessible name, so it isn't read twice. Default true.
		 */
		describe?: boolean;
	}

	let {
		children,
		tooltipContent,
		text,
		html,
		location = 'top',
		maxWidth = '18.75rem',
		offsetDistance = 4,
		showArrow = true,
		delay = 0,
		onOpen,
		disabled = false,
		describe = true
	}: TooltipProps = $props();

	const uid = $props.id();
	/** The floating tooltip's id. */
	const tooltipId = `${uid}-tooltip`;
	/** The content is mirrored in a hidden element that is always in the DOM, so screen readers
	 *  get the description on focus without waiting for the tooltip to render. */
	const descriptionId = `${uid}-description`;

	/** Half the arrow's base and its full height — the triangle is 2x wide, 1x tall. */
	const ARROW_SIZE = 6;
	/** Matches .tooltip-v2-content border-radius (`--ui-radius-sm`, ~6px by default) so the
	 * arrow never sits on a rounded corner. */
	const CORNER_RADIUS = 6;
	/** Minimum gap between the tooltip and the viewport edge. */
	const VIEWPORT_PADDING = 5;

	const OPPOSITE_SIDE: Record<Side, Side> = {
		top: 'bottom',
		bottom: 'top',
		left: 'right',
		right: 'left'
	};

	// State
	let open = $state(false);
	/** False until the tooltip has been measured and placed; it stays hidden until then. */
	let positioned = $state(false);
	let referenceElement: HTMLElement | null = $state(null);
	let tooltipElement: HTMLElement | null = $state(null);
	let timeoutId: number | null = null;
	/** Pending hide after the mouse left the trigger or the tooltip. */
	let hideTimer: number | null = null;
	let rafId: number | null = null;
	/** Ancestor the tooltip's left/top actually resolve against, if not the viewport. */
	let fixedContainer: HTMLElement | null = null;

	// Position state
	let tooltipStyle = $state('left: 0px; top: 0px;');
	let arrowStyle = $state('');
	let actualPlacement = $state<TooltipLocation>('top');

	// Check if tooltip has any content
	const hasContent = $derived(!!(text || html || tooltipContent));
	const visible = $derived(open && hasContent && !disabled);

	/** True while the open tooltip was opened by touch (it hides on outside tap / timeout). */
	let touchOpen = $state(false);
	let longPressTimer: number | null = null;
	let touchHideTimer: number | null = null;
	let touchStart: { x: number; y: number } | null = null;
	let lastTouchAt = -Infinity;
	/** Whether this tooltip is counted in the shared `openCount`. */
	let counted = false;
	/** Set once a long-press has shown the tooltip, so the press doesn't also activate the control. */
	let suppressClick = false;

	function handleMouseEnter() {
		if (disabled || !hasContent) return;

		cancelPending();

		if (delay > 0 && !isWarm()) {
			timeoutId = window.setTimeout(() => {
				timeoutId = null;
				showTooltip();
			}, delay);
		} else {
			showTooltip();
		}
	}

	function handleMouseLeave() {
		cancelPending();
		hideTooltip();
	}

	function cancelPending() {
		if (timeoutId !== null) {
			clearTimeout(timeoutId);
			timeoutId = null;
		}
		if (hideTimer !== null) {
			clearTimeout(hideTimer);
			hideTimer = null;
		}
		clearLongPress();
	}

	/** Hide after a short grace period, so the mouse can cross the gap onto the tooltip. */
	function scheduleHide() {
		cancelPending();
		hideTimer = window.setTimeout(() => {
			hideTimer = null;
			hideTooltip();
		}, HOVER_GRACE_MS);
	}

	function clearLongPress() {
		if (longPressTimer !== null) {
			clearTimeout(longPressTimer);
			longPressTimer = null;
		}
		touchStart = null;
	}

	// Hover uses pointer events so a tap's emulated mouseenter/mouseleave are ignored; touch
	// and pen are handled by handlePointerDown instead.
	function handlePointerEnter(event: PointerEvent) {
		if (event.pointerType === 'mouse') handleMouseEnter();
	}

	function handlePointerLeave(event: PointerEvent) {
		if (event.pointerType === 'mouse') scheduleHide();
	}

	// The tooltip itself is hoverable (WCAG 1.4.13): entering it keeps it open, leaving it
	// closes it unless the mouse goes back to the trigger.
	function handleTooltipPointerEnter(event: PointerEvent) {
		if (event.pointerType !== 'mouse' || !open) return;
		if (hideTimer !== null) {
			clearTimeout(hideTimer);
			hideTimer = null;
		}
	}

	function handleTooltipPointerLeave(event: PointerEvent) {
		if (event.pointerType !== 'mouse' || !open) return;
		// Hiding would drop focus that has moved into rich content; focusout closes it instead.
		if (tooltipElement?.contains(document.activeElement)) return;
		scheduleHide();
	}

	function handleTooltipFocusOut(event: FocusEvent) {
		const next = event.relatedTarget as Node | null;
		if (next && (referenceElement?.contains(next) || tooltipElement?.contains(next))) return;
		cancelPending();
		hideTooltip();
	}

	function handleFocusIn() {
		// Tapping a control focuses it on some platforms; that isn't keyboard navigation and
		// must not show the tooltip, or every tap on a button would.
		if (performance.now() - lastTouchAt < TOUCH_FOCUS_MS) return;
		handleMouseEnter();
	}

	function handleFocusOut(event: FocusEvent) {
		if (touchOpen) return;
		// Focus moving into the tooltip's own content (e.g. a button in a rich tooltip) keeps it.
		const next = event.relatedTarget as Node | null;
		if (next && tooltipElement?.contains(next)) return;
		handleMouseLeave();
	}

	/**
	 * Touch and pen: a tap on an interactive control (button, link, input, ...) still activates
	 * it, so on those the tooltip needs a long-press (500ms), and the click that ends the press
	 * is swallowed. Anywhere else — an icon, label text, a disabled control — a tap toggles the
	 * tooltip. A touch-opened tooltip hides on the next tap outside the trigger or after 4s.
	 */
	function handlePointerDown(event: PointerEvent) {
		if (event.pointerType === 'mouse') return;
		lastTouchAt = performance.now();
		suppressClick = false;
		if (disabled || !hasContent) return;

		const target = event.target as Element | null;
		const control = target?.closest(INTERACTIVE);
		const activates =
			!!control && referenceElement?.contains(control) && !control.matches(':disabled');

		if (!activates) {
			if (open) {
				cancelPending();
				hideTooltip();
			} else {
				showFromTouch();
			}
			return;
		}

		clearLongPress();
		touchStart = { x: event.clientX, y: event.clientY };
		longPressTimer = window.setTimeout(() => {
			longPressTimer = null;
			touchStart = null;
			suppressClick = true;
			showFromTouch();
		}, LONG_PRESS_MS);
	}

	function handlePointerMove(event: PointerEvent) {
		if (!touchStart) return;
		const dx = event.clientX - touchStart.x;
		const dy = event.clientY - touchStart.y;
		if (dx * dx + dy * dy > MOVE_TOLERANCE * MOVE_TOLERANCE) clearLongPress();
	}

	function handleClickCapture(event: MouseEvent) {
		if (!suppressClick) return;
		suppressClick = false;
		event.preventDefault();
		event.stopPropagation();
	}

	function handleContextMenu(event: MouseEvent) {
		// A long-press also raises the platform's context menu / callout.
		if (performance.now() - lastTouchAt < LONG_PRESS_MS * 3 && (touchOpen || longPressTimer)) {
			event.preventDefault();
		}
	}

	function releaseCount() {
		if (!counted) return;
		counted = false;
		openCount--;
		lastClosedAt = performance.now();
	}

	function showFromTouch() {
		cancelPending();
		showTooltip();
		touchOpen = true;
		if (touchHideTimer !== null) clearTimeout(touchHideTimer);
		touchHideTimer = window.setTimeout(() => {
			touchHideTimer = null;
			hideTooltip();
		}, TOUCH_HIDE_MS);
	}

	function showTooltip() {
		if (open) return;

		// Reopened while still fading out: the same element comes back, so let it take the
		// pointer again.
		if (tooltipElement) delete tooltipElement.dataset.closing;
		// Plain flag, not `open`: the teardown effect below must not track state.
		counted = true;
		openCount++;
		// The floating element is remounted on every open, so it starts unmeasured.
		// Keeping it hidden until the positioning effect has run stops the fade-in
		// from playing at the coordinates left over from the previous open.
		positioned = false;
		open = true;
		onOpen?.(true);
	}

	function hideTooltip() {
		if (!open) return;

		releaseCount();
		touchOpen = false;
		if (touchHideTimer !== null) {
			clearTimeout(touchHideTimer);
			touchHideTimer = null;
		}
		// The element stays on screen while it fades out; it must not catch clicks meanwhile.
		if (tooltipElement) tooltipElement.dataset.closing = '';
		open = false;
		onOpen?.(false);
	}

	function clamp(value: number, min: number, max: number): number {
		return Math.max(min, Math.min(value, max));
	}

	/** Viewport coordinates of the origin that left/top are measured from. */
	function containingBlockOrigin(): { x: number; y: number } {
		if (!fixedContainer) return { x: 0, y: 0 };

		const rect = fixedContainer.getBoundingClientRect();
		const style = getComputedStyle(fixedContainer);

		// Fixed descendants resolve against the padding box, so drop the border.
		return {
			x: rect.left + (parseFloat(style.borderLeftWidth) || 0),
			y: rect.top + (parseFloat(style.borderTopWidth) || 0)
		};
	}

	function positionTooltip() {
		// Read the geometry props before any early return, so that calling this from
		// an effect always registers them as dependencies and a prop changed while
		// the tooltip is open re-anchors it.
		const preferred = location;
		const offset = offsetDistance + (showArrow ? ARROW_SIZE : 0);

		if (!referenceElement || !tooltipElement) return;

		const refRect = referenceElement.getBoundingClientRect();
		const tooltipRect = tooltipElement.getBoundingClientRect();

		// A zero-sized box means layout has not happened yet; anchoring to it would
		// pin the tooltip to dimensions that are about to change.
		if (tooltipRect.width === 0 || tooltipRect.height === 0) return;

		const { position, placement } = resolvePlacement(preferred, refRect, tooltipRect, offset);

		// `position` is in viewport space, which is what the arrow maths below wants
		// too. Only the style needs translating into the containing block's space.
		const origin = containingBlockOrigin();

		actualPlacement = placement;
		tooltipStyle = `left: ${Math.round(position.left - origin.x)}px; top: ${Math.round(position.top - origin.y)}px;`;
		arrowStyle = showArrow ? calculateArrowPosition(placement, refRect, position, tooltipRect) : '';
		positioned = true;
	}

	/** Coalesce bursts of scroll/resize events into one reposition per frame. */
	function schedulePosition() {
		if (rafId !== null) return;

		rafId = requestAnimationFrame(() => {
			rafId = null;
			positionTooltip();
		});
	}

	function resolvePlacement(
		preferred: TooltipLocation,
		refRect: DOMRect,
		tooltipRect: DOMRect,
		offset: number
	): { position: { left: number; top: number }; placement: TooltipLocation } {
		// clientWidth/Height exclude the scrollbars, which window.innerWidth includes.
		const viewportWidth = document.documentElement.clientWidth;
		const viewportHeight = document.documentElement.clientHeight;

		const [side, alignment] = preferred.split('-') as [Side, string | undefined];

		const space = {
			top: refRect.top - VIEWPORT_PADDING,
			bottom: viewportHeight - refRect.bottom - VIEWPORT_PADDING,
			left: refRect.left - VIEWPORT_PADDING,
			right: viewportWidth - refRect.right - VIEWPORT_PADDING
		};
		const required =
			side === 'top' || side === 'bottom'
				? tooltipRect.height + offset
				: tooltipRect.width + offset;

		// Flip only when the preferred side cannot fit *and* the opposite side is
		// roomier — flipping into an equally cramped side just moves the problem.
		let chosen = side;
		if (space[side] < required && space[OPPOSITE_SIDE[side]] > space[side]) {
			chosen = OPPOSITE_SIDE[side];
		}

		const placement = (alignment ? `${chosen}-${alignment}` : chosen) as TooltipLocation;
		const position = calculatePosition(placement, refRect, tooltipRect, offset);

		// Shift back inside the viewport. The arrow is clamped separately so it keeps
		// pointing at the trigger after the box slides away from it.
		position.left = clamp(
			position.left,
			VIEWPORT_PADDING,
			viewportWidth - tooltipRect.width - VIEWPORT_PADDING
		);
		position.top = clamp(
			position.top,
			VIEWPORT_PADDING,
			viewportHeight - tooltipRect.height - VIEWPORT_PADDING
		);

		return { position, placement };
	}

	function calculatePosition(
		placement: string,
		refRect: DOMRect,
		tooltipRect: DOMRect,
		offset: number
	): { left: number; top: number } {
		let left = 0;
		let top = 0;

		const [side, alignment] = placement.split('-');

		switch (side) {
			case 'top':
				top = refRect.top - tooltipRect.height - offset;
				left = refRect.left + refRect.width / 2 - tooltipRect.width / 2;
				if (alignment === 'start') left = refRect.left;
				if (alignment === 'end') left = refRect.right - tooltipRect.width;
				break;

			case 'bottom':
				top = refRect.bottom + offset;
				left = refRect.left + refRect.width / 2 - tooltipRect.width / 2;
				if (alignment === 'start') left = refRect.left;
				if (alignment === 'end') left = refRect.right - tooltipRect.width;
				break;

			case 'left':
				left = refRect.left - tooltipRect.width - offset;
				top = refRect.top + refRect.height / 2 - tooltipRect.height / 2;
				if (alignment === 'start') top = refRect.top;
				if (alignment === 'end') top = refRect.bottom - tooltipRect.height;
				break;

			case 'right':
				left = refRect.right + offset;
				top = refRect.top + refRect.height / 2 - tooltipRect.height / 2;
				if (alignment === 'start') top = refRect.top;
				if (alignment === 'end') top = refRect.bottom - tooltipRect.height;
				break;
		}

		return { left, top };
	}

	function calculateArrowPosition(
		placement: TooltipLocation,
		refRect: DOMRect,
		tooltipPos: { left: number; top: number },
		tooltipRect: DOMRect
	): string {
		const [side] = placement.split('-');

		const refCenterX = refRect.left + refRect.width / 2;
		const refCenterY = refRect.top + refRect.height / 2;

		// Aim at the trigger's centre, but never past the tooltip's rounded corners —
		// an unclamped arrow floats off the box once the tooltip has been shifted.
		const inset = CORNER_RADIUS + ARROW_SIZE;
		const arrowX = clamp(refCenterX - tooltipPos.left, inset, tooltipRect.width - inset);
		const arrowY = clamp(refCenterY - tooltipPos.top, inset, tooltipRect.height - inset);

		const transparent = `${ARROW_SIZE}px solid transparent`;
		const filled = `${ARROW_SIZE}px solid var(--tooltip-bg)`;
		// Negative margin centres the triangle on the aim point; the 100% offsets sit
		// it flush against the edge so it spans the whole gap to the trigger.
		const centreX = `margin-left: ${-ARROW_SIZE}px;`;
		const centreY = `margin-top: ${-ARROW_SIZE}px;`;

		switch (side) {
			case 'top':
				// Bottom edge, pointing down
				return `left: ${Math.round(arrowX)}px; top: 100%; ${centreX} border-left: ${transparent}; border-right: ${transparent}; border-top: ${filled};`;

			case 'bottom':
				// Top edge, pointing up
				return `left: ${Math.round(arrowX)}px; bottom: 100%; ${centreX} border-left: ${transparent}; border-right: ${transparent}; border-bottom: ${filled};`;

			case 'left':
				// Right edge, pointing right at the trigger
				return `top: ${Math.round(arrowY)}px; left: 100%; ${centreY} border-top: ${transparent}; border-bottom: ${transparent}; border-left: ${filled};`;

			case 'right':
				// Left edge, pointing left at the trigger
				return `top: ${Math.round(arrowY)}px; right: 100%; ${centreY} border-top: ${transparent}; border-bottom: ${transparent}; border-right: ${filled};`;

			default:
				return '';
		}
	}

	// Keep the tooltip anchored for as long as it is on screen. Runs before paint,
	// so the first frame is already in the right place.
	$effect(() => {
		if (!visible || !tooltipElement || !referenceElement) return;

		const tooltip = tooltipElement;
		const reference = referenceElement;

		// The tooltip is promoted to the top layer (the topLayer attachment), where left/top
		// always resolve against the viewport — inside a modal Dialog included.
		// Only the no-Popover-API fallback has to correct for a transformed
		// ancestor. Resolved once per open rather than per reposition: walking the
		// ancestor chain with getComputedStyle is too costly for every scroll frame.
		fixedContainer = supportsPopover() ? null : findFixedContainingBlock(tooltip);

		// Reads location/offsetDistance/showArrow, so this effect re-runs when they
		// change. maxWidth is covered by the observer below: it resizes the box.
		positionTooltip();

		// Content that grows, shrinks or reflows after the fact — async data, images,
		// a font swap, a reactive snippet — invalidates the measurements above.
		const observer = new ResizeObserver(() => positionTooltip());
		observer.observe(tooltip);
		observer.observe(reference);
		// A centred container (a dialog) moves the trigger when it resizes without
		// resizing the trigger itself, so neither observer above would notice.
		if (fixedContainer) observer.observe(fixedContainer);

		// Capture phase so scrolling any ancestor container counts, not just the page.
		window.addEventListener('scroll', schedulePosition, true);
		window.addEventListener('resize', schedulePosition);

		return () => {
			observer.disconnect();
			window.removeEventListener('scroll', schedulePosition, true);
			window.removeEventListener('resize', schedulePosition);
			fixedContainer = null;

			if (rafId !== null) {
				cancelAnimationFrame(rafId);
				rafId = null;
			}
		};
	});

	$effect(() => {
		if (!visible) return;

		// Bubble phase on window, so anything inside that handles Escape itself runs first. Only
		// the tooltip closes: the key is consumed, so e.g. a surrounding Dialog stays open.
		const onKeydown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || event.defaultPrevented || !open) return;
			cancelPending();
			hideTooltip();
			event.preventDefault();
			event.stopPropagation();
		};

		window.addEventListener('keydown', onKeydown);
		return () => window.removeEventListener('keydown', onKeydown);
	});

	// Losing the content or being disabled mid-hover has to close the tooltip, not
	// just hide it, or onOpen would be left reporting an open tooltip.
	$effect(() => {
		if (open && (disabled || !hasContent)) {
			cancelPending();
			hideTooltip();
		}
	});

	// A touch-opened tooltip closes on the next tap outside its trigger.
	$effect(() => {
		if (!touchOpen) return;

		const onPointerDown = (event: PointerEvent) => {
			const target = event.target as Node;
			if (referenceElement?.contains(target) || tooltipElement?.contains(target)) return;
			hideTooltip();
		};

		document.addEventListener('pointerdown', onPointerDown, true);
		return () => document.removeEventListener('pointerdown', onPointerDown, true);
	});

	// Point the trigger's focusable element at the description, so screen readers announce the
	// tooltip with the control. Re-applied if the trigger's content changes; tokens already in
	// aria-describedby are kept.
	$effect(() => {
		const reference = referenceElement;
		if (!reference || disabled || !hasContent || !describe) return;

		const id = descriptionId;
		let target: Element | null = null;

		const apply = () => {
			const next = reference.querySelector(DESCRIBABLE);
			if (next === target) return;
			if (target) removeToken(target, 'aria-describedby', id);
			target = next;
			if (target) addToken(target, 'aria-describedby', id);
		};

		apply();
		const observer = new MutationObserver(apply);
		observer.observe(reference, { childList: true, subtree: true });

		return () => {
			observer.disconnect();
			if (target) removeToken(target, 'aria-describedby', id);
		};
	});

	// Drop pending timers, and release the shared open count, if destroyed while showing.
	$effect(() => {
		return () => {
			cancelPending();
			if (touchHideTimer !== null) clearTimeout(touchHideTimer);
			releaseCount();
		};
	});
</script>

<div class="tooltip-v2-container">
	<!-- Reference Element: a passive wrapper — the interactive element (e.g. button) is
	     provided by children; focusin/focusout bubble up from it, unlike focus/blur -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		bind:this={referenceElement}
		class="tooltip-v2-trigger"
		onpointerenter={handlePointerEnter}
		onpointerleave={handlePointerLeave}
		onpointerdown={handlePointerDown}
		onpointermove={handlePointerMove}
		onpointerup={clearLongPress}
		onpointercancel={clearLongPress}
		onclickcapture={handleClickCapture}
		oncontextmenu={handleContextMenu}
		onfocusin={handleFocusIn}
		onfocusout={handleFocusOut}
	>
		{@render children()}
	</div>

	{#if hasContent && !disabled && describe}
		<div id={descriptionId} hidden>
			{#if text}{text}{:else if html}{@html html}{:else if tooltipContent}{@render tooltipContent()}{/if}
		</div>
	{/if}

	<!-- Floating Tooltip: mouse handlers only keep it open while hovered -->
	{#if visible}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<div
			bind:this={tooltipElement}
			class={['tooltip-v2-floating', { 'is-positioned': positioned }]}
			style="{tooltipStyle} max-width: {maxWidth};"
			data-placement={actualPlacement}
			id={tooltipId}
			role="tooltip"
			{@attach fromAction(topLayer)}
			transition:fade={{ duration: 150 }}
			onpointerenter={handleTooltipPointerEnter}
			onpointerleave={handleTooltipPointerLeave}
			onfocusout={handleTooltipFocusOut}
		>
			<div class="tooltip-v2-content">
				{#if text}
					<span>{text}</span>
				{:else if html}
					{@html html}
				{:else if tooltipContent}
					{@render tooltipContent()}
				{/if}
			</div>

			{#if showArrow}
				<div class="tooltip-v2-arrow" style={arrowStyle}></div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.tooltip-v2-container {
		display: inline-block;
	}

	.tooltip-v2-trigger {
		width: auto;
		display: inline-block;
	}

	.tooltip-v2-floating {
		position: fixed;
		left: 0;
		top: 0;
		z-index: 9999;
		/* Size the box independently of where it sits. With auto width the available
		   space is viewportWidth - left, so measuring and then moving the tooltip
		   would change the size it was measured at and retrigger the observer. */
		width: max-content;
		/* Revealed by .is-positioned once measured, so it is never painted at a
		   stale position. */
		visibility: hidden;
		--tooltip-bg: #e0e0e0;
		--tooltip-text: #333;
	}

	.tooltip-v2-floating.is-positioned {
		visibility: visible;
	}

	/* Fading out after close: never intercept the pointer */
	.tooltip-v2-floating:global([data-closing]) {
		pointer-events: none;
	}

	:global(.dark) .tooltip-v2-floating {
		--tooltip-bg: rgb(51, 52, 57);
		--tooltip-text: #e5e5e5;
	}

	.tooltip-v2-content {
		background: var(--tooltip-bg);
		color: var(--tooltip-text);
		padding: 0.5rem 0.75rem;
		border-radius: var(--ui-radius-sm);
		font-size: 0.875rem;
		line-height: 1.4;
		overflow-wrap: break-word;
	}

	:global(.dark) .tooltip-v2-content {
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
	}

	.tooltip-v2-arrow {
		position: absolute;
		width: 0;
		height: 0;
		pointer-events: none;
	}

	/* Handle HTML content spacing */
	.tooltip-v2-content :global(p) {
		margin: 0;
	}

	.tooltip-v2-content :global(p + p) {
		margin-top: 0.5rem;
	}

	.tooltip-v2-content :global(ul),
	.tooltip-v2-content :global(ol) {
		margin: 0;
		padding-left: 1.25rem;
	}

	.tooltip-v2-content :global(code) {
		background: rgba(255, 255, 255, 0.1);
		padding: 0.125rem 0.25rem;
		border-radius: 0.1875rem;
		font-size: 0.85em;
	}

	:global(.dark) .tooltip-v2-content :global(code) {
		background: rgba(255, 255, 255, 0.05);
	}
</style>
