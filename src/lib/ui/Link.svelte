<script lang="ts">
	import { resolve } from '$app/paths';
	import { interceptLinkClick } from '#lib/util/interceptLinkClick.js';
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';

	export interface LinkProps extends Omit<
		HTMLAnchorAttributes,
		'href' | 'rel' | 'target' | 'download' | 'class' | 'children' | 'onclick'
	> {
		/** URL to navigate to */
		href?: string;
		/** Relationship attribute for the link */
		rel?: string;
		/** Link target attribute */
		target?: '_self' | '_blank' | undefined;
		/** Download the linked URL instead of navigating. `true` keeps the server's filename */
		download?: boolean | string;
		/** Additional CSS classes */
		class?: string;
		/** Link content */
		children?: Snippet;
		/** Click event handler */
		onclick?: (event: MouseEvent) => void;
		/** Value for the `aria-current` attribute (e.g. `'page'` for the current page) */
		ariaCurrent?: 'page' | 'step' | 'location' | 'date' | 'time' | 'true' | undefined;
		/**
		 * Accessible name for the link (sets `aria-label`). Use it for icon-only links or when the
		 * visible content does not describe the destination
		 */
		ariaLabel?: string;
	}

	let {
		href,
		rel = '',
		target = undefined,
		download = undefined,
		class: classes = '',
		children,
		onclick,
		ariaCurrent = undefined,
		ariaLabel = undefined,
		...rest
	}: LinkProps = $props();
</script>

<!-- Extra attributes (aria-*, data-*, title, id) are spread first so they can override the
	 preload default, while the props that drive navigation always come from this component -->
<a
	data-sveltekit-preload-data="hover"
	{...rest}
	{target}
	class={classes}
	href={href?.startsWith('/') ? resolve(href as any) : href}
	{rel}
	download={download === true ? '' : download || undefined}
	aria-current={ariaCurrent ?? rest['aria-current']}
	aria-label={ariaLabel || rest['aria-label'] || undefined}
	onclick={(e) => interceptLinkClick(e, { href, target, onclick })}
>
	{@render children?.()}
</a>
