<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import Icon from '#lib/icon/Icon.svelte';
	import loaderSvg from '#lib/icon/loader.svg?raw';

	/**
	 * A spinner with a `role="status"` label that screen readers announce once it is shown.
	 *
	 * The overlay (the default, without `inline`) only blocks the pointer. Content underneath can
	 * still be reached and used with the keyboard, and assistive technology isn't told it is
	 * loading. Mark the covered container yourself while the loader is shown:
	 *
	 * ```svelte
	 * <div style="position: relative">
	 * 	<div aria-busy={loading} inert={loading}>...content...</div>
	 * 	{#if loading}<Loader />{/if}
	 * </div>
	 * ```
	 *
	 * `aria-busy="true"` tells screen readers the region is updating. Add `inert` too when the
	 * content must not be used while it loads. `inert` also hides everything inside it from screen
	 * readers, so keep the Loader outside the inert element (as above) or its label won't be
	 * announced.
	 */
	export interface LoaderProps {
		/**
		 * Render inline instead of as an overlay covering the nearest positioned ancestor. The
		 * overlay doesn't stop keyboard use of what it covers: set `aria-busy` (and `inert` if
		 * needed) on that container, as described on `LoaderProps`.
		 */
		inline?: boolean;
		/** Custom size for the loader icon */
		sizeOverride?: string;
		/**
		 * Milliseconds to wait before showing the loader, so fast loads finish before it appears
		 * instead of flashing it. Use 0 to show it at once.
		 */
		delay?: number;
		/**
		 * Milliseconds the loader takes to fade in once the delay has passed. Defaults to 200 for the
		 * overlay and 0 (appears at once) when `inline`.
		 */
		fadeIn?: number;
		/**
		 * Milliseconds the loader takes to fade out when removed. Defaults to 200 for the overlay
		 * and 0 when `inline`, since inline loaders are usually swapped for other content in place
		 * and would sit beside it while fading. Skipped if the loader goes before it was shown.
		 */
		fadeOut?: number;
		/**
		 * Backdrop colour of the overlay (any CSS colour), used in both light and dark mode.
		 * Defaults to translucent white, or translucent black in dark mode. Also settable with the
		 * `--loader-backdrop` custom property. Ignored when `inline`.
		 */
		backdrop?: string;
		/** Text announced to screen readers once the loader is shown */
		label?: string;
		/** Additional CSS classes */
		class?: string;
	}

	let {
		inline = false,
		sizeOverride = '3.125rem',
		delay = 150,
		fadeIn = inline ? 0 : 200,
		fadeOut = inline ? 0 : 200,
		backdrop,
		label = 'Loading',
		class: classes = ''
	}: LoaderProps = $props();

	// The label is added after the delay rather than rendered with the element: screen readers
	// announce a change inside an existing live region, and loads faster than the delay stay silent
	let shown = $state(false);

	$effect(() => {
		if (delay <= 0) {
			shown = true;
			return;
		}
		const timer = setTimeout(() => (shown = true), delay);
		return () => clearTimeout(timer);
	});

	// Fades out from whatever opacity the fade-in had reached. A loader removed before it was shown
	// goes at once, so an invisible overlay doesn't linger
	function fadeAway(node: HTMLElement): TransitionConfig {
		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const opacity = +getComputedStyle(node).opacity;
		return {
			duration: shown && !reduceMotion ? Math.max(fadeOut, 0) : 0,
			css: (t) => `opacity: ${t * opacity}; pointer-events: none;`
		};
	}
</script>

<span
	class={[`loader flex ${classes}`, { 'full-screen': !inline }]}
	role="status"
	out:fadeAway
	style:--loader-delay="{Math.max(delay, 0)}ms"
	style:--loader-fade-in="{Math.max(fadeIn, 0)}ms"
	style:--loader-backdrop={backdrop}
>
	<span class="loader-icon" aria-hidden="true">
		<Icon size={sizeOverride} class="spin" svg={loaderSvg} />
	</span>
	<span class="loader-label">{shown ? label : ''}</span>
</span>

<style>
	@keyframes -global-ckw {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes loader-fade-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	/* Hidden for the delay, then faded in. Done in CSS (not with the timer) so it also holds before
	   hydration; an overlay still blocks clicks while it is invisible, but not while fading out */
	.loader {
		animation: loader-fade-in var(--loader-fade-in, 200ms) ease-out var(--loader-delay, 150ms) both;
	}

	.loader-icon {
		display: inline-flex;
	}

	.loader-label {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	.full-screen {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		z-index: 30;
		display: flex;
		align-items: center;
		justify-content: center;
		background-color: var(--loader-backdrop, rgba(255, 255, 255, 0.75));
		border-radius: 0.25rem;
		color: var(--ui-primary-text-color);
	}

	:global(.dark) .full-screen {
		background-color: var(--loader-backdrop, rgba(0, 0, 0, 0.75));
		color: var(--ui-accent);
	}

	:global(span.spin) {
		display: inline-block;
		transform-origin: 50% 50%;
		animation: ckw 2s linear infinite;
	}

	@media (prefers-reduced-motion: reduce) {
		.loader {
			animation-duration: 0s;
		}
	}
</style>
