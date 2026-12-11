<script lang="ts">
	import type { Snippet } from 'svelte';
	import '../styles.css';
	import '../app.css';

	export interface AppShellProps {
		/** Application content (includes global styles) */
		children: Snippet;
		/**
		 * Id of the page's main content element, the target of the "Skip to content" link.
		 * AppShell does not render that element: wrap the page content (not the Navbar or
		 * Sidenav) in `<main id="main" tabindex="-1">` yourself, or pass the id you use here.
		 * If no element has this id, the link falls back to the first `<main>` on the page.
		 * @default 'main'
		 */
		mainId?: string;
		/**
		 * Render a "Skip to content" link as the first focusable element. It stays visually
		 * hidden until it receives keyboard focus.
		 * @default true
		 */
		skipLink?: boolean;
		/**
		 * Text of the skip link.
		 * @default 'Skip to content'
		 */
		skipLinkLabel?: string;
	}

	let {
		children,
		mainId = 'main',
		skipLink = true,
		skipLinkLabel = 'Skip to content'
	}: AppShellProps = $props();

	/** Moves focus to the main content, so the next Tab continues from there. */
	function skipToContent(event: MouseEvent) {
		const target =
			(mainId ? document.getElementById(mainId) : null) ?? document.querySelector('main');
		if (!target) return;
		// Handle it here instead of navigating to the hash: the router would only scroll,
		// and an element without a tabindex can't take focus.
		event.preventDefault();
		if (!target.hasAttribute('tabindex')) {
			target.setAttribute('tabindex', '-1');
			target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
		}
		target.focus();
	}
</script>

{#if skipLink}
	<a class="skip-link sr-only-focusable" href="#{mainId}" onclick={skipToContent}>
		{skipLinkLabel}
	</a>
{/if}

{@render children?.()}

<style>
	.skip-link {
		position: fixed;
		top: 0.5rem;
		left: 0.5rem;
		z-index: 1100;
		padding: 0.5rem 1rem;
		border-radius: var(--ui-radius);
		background: var(--ui-primary);
		color: var(--ui-primary-contrast-color);
		font-weight: 600;
		text-decoration: none;
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
	}

	.skip-link:focus-visible {
		outline: 0.125rem solid var(--ui-focus-color);
		outline-offset: 2px;
	}
</style>
