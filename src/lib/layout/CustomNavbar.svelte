<script lang="ts">
	import type { Snippet } from 'svelte';

	export interface CustomNavbarProps {
		/** Header text for the mobile drawer */
		drawerHeader?: string | undefined;
		/** Navbar content */
		children: Snippet;
	}

	let { drawerHeader = undefined, children }: CustomNavbarProps = $props();
</script>

<header>
	<div class="inner-navbar container">
		{@render children?.()}
	</div>
</header>

<style>
	header {
		position: sticky;
		top: 0;
		z-index: 40;
		height: var(--header-height);

		display: flex;

		background: var(--ui-primary);

		align-items: center;
		padding: 0 1rem;
	}

	:global(.dark) header {
		background: black;
	}
</style>
