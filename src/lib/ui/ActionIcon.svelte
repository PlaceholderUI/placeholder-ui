<script lang="ts">
	import Button, { type ButtonPassThroughAttributes } from './Button.svelte';
	import Tooltip from './Tooltip.svelte';
	import Icon from '#lib/icon/Icon.svelte';
	import type { ButtonVariant } from './ButtonVariant.js';

	/**
	 * Any other attribute (`id`, `title`, `aria-expanded`, `aria-controls`, `aria-pressed`,
	 * `aria-haspopup`, `aria-current`, `data-*`, ...) is passed through to the rendered `<button>`
	 * or `<a>`.
	 */
	export interface ActionIconProps extends ButtonPassThroughAttributes {
		/** Visual style variant */
		variant?: ButtonVariant;
		/** URL to navigate to (renders as anchor) */
		href?: string;
		/** Show loading state */
		loading?: boolean;
		/** Disable the button */
		disabled?: boolean;
		/** Style as an input button (for form inputs) */
		inputButton?: boolean;
		/** Size of the icon */
		size?: string;
		/** Raw SVG HTML string. Do NOT use external/user input - it will be executed in the browser */
		svg: string;
		/** Link target attribute (when href is provided) */
		target?: undefined | '_self' | '_blank';
		/** Additional CSS classes */
		class?: string;
		/** Click event handler */
		onclick?: (event: MouseEvent) => void;
		/** Tooltip text on hover. Also used as the accessible label when no `ariaLabel` is given */
		tooltip?: string;
		/** Accessible label for the button (recommended — the icon has no text) */
		ariaLabel?: string;
	}

	let {
		variant = 'auto-subtle',
		href = undefined,
		loading = false,
		disabled = false,
		inputButton = false,
		size = '1.25rem',
		svg,
		target = undefined,
		class: buttonClass = '',
		onclick = undefined,
		tooltip = undefined,
		ariaLabel = undefined,
		'aria-label': ariaLabelAttribute = undefined,
		...rest
	}: ActionIconProps = $props();

	let element = $state<HTMLButtonElement | HTMLAnchorElement>();

	/** The name given explicitly; the tooltip text stands in for it when there is none */
	let explicitLabel = $derived(ariaLabel ?? ariaLabelAttribute);
	let label = $derived(explicitLabel ?? (rest['aria-labelledby'] ? undefined : tooltip));
	/** Don't also describe the button with the tooltip when the tooltip already names it */
	let tooltipDescribes = $derived(!label || label !== tooltip);

	// The button holds only an icon, so without a label it has no accessible name at all.
	// import.meta.env.DEV (Vite) rather than $app/environment, which SvelteKit 3 renamed
	let warned = false;
	$effect(() => {
		if (!import.meta.env.DEV || warned) return;
		if (label || rest['aria-labelledby'] || rest.title) return;
		warned = true;
		console.warn(
			'ActionIcon: icon-only button has no accessible name. Pass `ariaLabel` or `tooltip`.',
			element
		);
	});
</script>

{#snippet buttonContent()}
	<Button
		{...rest}
		bind:element
		{variant}
		{href}
		{disabled}
		{loading}
		{target}
		iconSize={size}
		class="action-icon {inputButton ? 'input-button' : ''} {buttonClass}"
		{onclick}
		ariaLabel={label}
	>
		{#if !loading}
			<Icon {svg} {size} />
		{/if}
	</Button>
{/snippet}

{#if tooltip}
	<Tooltip text={tooltip} describe={tooltipDescribes}>
		{@render buttonContent()}
	</Tooltip>
{:else}
	{@render buttonContent()}
{/if}

<style>
	:global(.pui-button.action-icon:active:not(:disabled, .is-loading)) {
		transform: translateY(0.0625rem);
	}
</style>
