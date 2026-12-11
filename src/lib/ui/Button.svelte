<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '#lib/icon/Icon.svelte';
	import type { ButtonVariant } from './ButtonVariant.js';
	import type { ButtonSize } from './ButtonSize.js';
	import Loader from './Loader.svelte';
	import { resolve } from '$app/paths';
	import { interceptLinkClick } from '#lib/util/interceptLinkClick.js';
	import type { HTMLAttributes, HTMLButtonAttributes } from 'svelte/elements';

	/**
	 * Any other attribute (`id`, `title`, `aria-*`, `data-*`, `name`, `value`, `form`, ...) is passed
	 * through to the rendered `<button>` or `<a>`.
	 */
	export type ButtonPassThroughAttributes = Omit<
		HTMLAttributes<HTMLElement>,
		keyof ButtonOwnProps | 'children' | 'onclick'
	> &
		Pick<HTMLButtonAttributes, 'name' | 'value' | 'form'>;

	/** Props specific to Button (the rest of `ButtonProps` is passed through as attributes) */
	export interface ButtonOwnProps {
		/** Visual style variant of the button */
		variant?: ButtonVariant;
		/** Size of the button */
		size?: ButtonSize;
		/** URL to navigate to (renders as anchor tag) */
		href?: string;
		/**
		 * Show loading spinner and ignore activation (clicks, Enter/Space, form submit). The button
		 * stays focusable and is exposed as `aria-disabled` and `aria-busy`, so keyboard focus is
		 * not lost while the action runs
		 */
		loading?: boolean;
		/** Disable the button */
		disabled?: boolean;
		/** Disable hover/click visual effects */
		effectsDisabled?: boolean;
		/** SVG icon to display on the left side */
		svg?: string;
		/** SVG icon to display on the right side */
		rightSvg?: string;
		/** Size of the icon(s) */
		iconSize?: string;
		/** Link target attribute (when href is provided) */
		target?: undefined | '_self' | '_blank';
		/** Relationship attribute (when href is provided). `rel="external"` skips client-side navigation */
		rel?: string;
		/** Download the linked URL instead of navigating (when href is provided). `true` keeps the server's filename */
		download?: boolean | string;
		/** Button type attribute (when rendered as a button, not a link) */
		type?: 'button' | 'submit' | 'reset';
		/** Additional CSS classes */
		class?: string;
		/** Button content */
		children: Snippet;
		/** Click event handler */
		onclick?: (event: MouseEvent) => void;
		/** Accessible label (use when the button has no visible text). An `aria-label` attribute also works */
		ariaLabel?: string;
		/** The rendered `<button>` or `<a>` element (bindable), e.g. to anchor a menu or popover to it */
		element?: HTMLButtonElement | HTMLAnchorElement;
	}

	export interface ButtonProps extends ButtonOwnProps, ButtonPassThroughAttributes {}

	let {
		variant = 'primary',
		size = 'md',
		href = undefined,
		loading = false,
		disabled = false,
		effectsDisabled = false,
		svg = undefined,
		rightSvg = undefined,
		iconSize = '1.125rem',
		target = undefined,
		rel = undefined,
		download = undefined,
		type = 'button',
		class: buttonClass = '',
		children,
		onclick = undefined,
		ariaLabel = undefined,
		element = $bindable(undefined),
		'aria-label': ariaLabelAttribute = undefined,
		...rest
	}: ButtonProps = $props();

	let resolvedAriaLabel = $derived(ariaLabel ?? ariaLabelAttribute ?? undefined);

	let isLink = $derived(!!href);

	// A loading button keeps focus (native `disabled` would drop it to <body>), so it is only
	// marked disabled for assistive tech and its activation is swallowed here instead
	let busy = $derived(loading && !disabled);

	function handleClick(event: MouseEvent) {
		if (loading) {
			// Also cancels form submission (including implicit submission with Enter)
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		onclick?.(event);
	}

	let elClass = $derived(
		`pui-button ${buttonClass} ${variant} size-${size}${effectsDisabled ? ' effects-disabled' : ''}`
	);
	let buttonElClass = $derived(`${elClass}${busy ? ' is-loading' : ''}`);
</script>

{#snippet buttonContent()}
	<div class="button">
		{#if loading}
			<div class="button-loader" style="height: {iconSize}">
				<Loader inline sizeOverride={iconSize} />
			</div>
		{:else if svg}
			<div class="button-icon">
				<Icon {svg} size={iconSize} />
			</div>
		{/if}
		{@render children?.()}
		{#if rightSvg}
			<div class="button-icon">
				<Icon svg={rightSvg} size={iconSize} />
			</div>
		{/if}
	</div>
{/snippet}

{#if isLink && href && !disabled}
	<a
		{...rest}
		bind:this={element}
		{target}
		{rel}
		download={download === true ? '' : download || undefined}
		class={elClass}
		aria-label={resolvedAriaLabel}
		href={href?.startsWith('/') ? resolve(href as any) : href}
		onclick={(e) => interceptLinkClick(e, { href, target, onclick })}
	>
		{@render buttonContent?.()}
	</a>
{:else}
	<button
		{...rest}
		bind:this={element}
		{type}
		class={buttonElClass}
		{disabled}
		aria-disabled={busy ? 'true' : rest['aria-disabled']}
		aria-busy={busy ? 'true' : rest['aria-busy']}
		aria-label={resolvedAriaLabel}
		onclick={handleClick}
	>
		{@render buttonContent()}
	</button>
{/if}

<style>
	.pui-button {
		padding: 0.5rem 1rem;
		border-radius: var(--ui-radius);
		cursor: pointer;
		transition: all 0.2s ease-in-out;
	}

	.size-xs {
		padding: 0.25rem 0.5rem;
		font-size: 0.75rem;
		line-height: 1rem;
	}

	.size-sm {
		padding: 0.375rem 0.75rem;
		font-size: 0.8125rem;
		line-height: 1.0625rem;
	}

	.size-md {
		padding: 0.5rem 1rem;
		font-size: 0.875rem;
		line-height: 1.125rem;
	}

	.size-lg {
		padding: 0.625rem 1.25rem;
		font-size: 1rem;
		line-height: 1.25rem;
	}

	.size-xl {
		padding: 0.75rem 1.5rem;
		font-size: 1.125rem;
		line-height: 1.375rem;
	}

	:global(.paper-title) .pui-button {
		padding: 0.35rem 0.5rem;
	}

	.white {
		--button-text-color: var(--ui-primary-text-color);
		--button-bg-color: white;
		--button-border: 0;
		--button-hover-bg-color: var(--ui-accent-hover-color);
		--button-hover-text-color: var(--ui-accent-contrast-color);
		--button-active-bg-color: var(--ui-tertiary-pressed-color);
		--button-active-text-color: var(--ui-tertiary-contrast-color);
		--button-outline-color: var(--ui-focus-color);
	}

	.secondary {
		font-weight: normal;
		box-sizing: border-box;
		--button-bg-color: var(--input-bg);
		--button-border: 1px solid var(--border-color);
		--button-hover-bg-color: var(--border-color);
		--button-active-bg-color: #aaaaaa;
		--button-outline-color: var(--text-color);
	}

	.secondary-subtle {
		font-weight: normal;
		box-sizing: border-box;
		--button-bg-color: transparent;
		--button-hover-bg-color: #aaaaaa66;
		--button-active-bg-color: #aaaaaa;
		--button-outline-color: var(--text-color);
	}

	.secondary-selected {
		--button-bg-color: var(--accent-color);
		--button-border: 1px solid var(--accent-color);
		--button-text-color: white;
		font-weight: normal;
	}

	.auto-subtle {
		--button-text-color: var(--ui-primary-text-color);
		--button-bg-color: initial;
		--button-hover-bg-color: var(--ui-accent);
		--button-hover-text-color: var(--ui-accent-contrast-color);
		--button-active-bg-color: var(--ui-primary);
		--button-active-text-color: var(--ui-primary-contrast-color);
		--button-outline-color: var(--ui-focus-color);
	}

	.danger {
		--button-text-color: white;
		--button-bg-color: var(--danger-bg);

		--button-hover-bg-color: var(--danger-bg-hover);

		--button-active-bg-color: #b02a37;

		--button-outline-color: var(--ui-focus-color);

		:global(.loader) {
			color: white;
		}
	}

	.danger-outline {
		--button-text-color: var(--danger-bg);
		--button-bg-color: initial;
		--button-border: 1px solid var(--danger-bg);
		--button-hover-text-color: white;
		--button-hover-bg-color: var(--danger-bg);
		--button-hover-border: 1px solid var(--danger-bg);
		--button-active-text-color: white;
		--button-active-bg-color: var(--danger-bg-hover);
		--button-active-border: 1px solid var(--danger-bg-hover);
		--button-outline-color: var(--ui-focus-color);
	}

	.danger-subtle {
		--button-text-color: var(--danger-bg);
		--button-bg-color: initial;
		--button-hover-text-color: white;
		--button-hover-bg-color: var(--danger-bg);
		--button-active-text-color: white;
		--button-active-bg-color: #b02a37;
		--button-outline-color: var(--ui-focus-color);
	}

	.accent {
		--button-text-color: var(--ui-accent-contrast-color);
		--button-bg-color: var(--ui-accent);
		--button-hover-bg-color: var(--ui-accent-hover-color);
		--button-active-bg-color: var(--ui-accent-pressed-color);
		--button-outline-color: var(--ui-focus-color);
	}

	.accent-outline {
		--button-text-color: var(--ui-accent);
		--button-bg-color: initial;
		--button-border: 1px solid var(--ui-accent);
		--button-hover-text-color: var(--ui-accent-contrast-color);
		--button-hover-bg-color: var(--ui-accent);
		--button-active-text-color: var(--ui-accent-contrast-color);
		--button-active-bg-color: var(--ui-accent-pressed-color);
		--button-active-border: 1px solid var(--ui-accent-pressed-color);
		--button-outline-color: var(--ui-focus-color);
	}

	.accent-subtle {
		--button-text-color: var(--ui-accent);
		--button-bg-color: initial;
		--button-hover-text-color: var(--ui-accent-contrast-color);
		--button-hover-bg-color: var(--ui-accent);
		--button-active-text-color: var(--ui-accent-contrast-color);
		--button-active-bg-color: var(--ui-accent-pressed-color);
		--button-outline-color: var(--ui-focus-color);
	}

	.primary {
		--button-bg-color: var(--ui-primary);
		--button-text-color: var(--ui-primary-contrast-color);
		--button-hover-bg-color: var(--ui-primary-hover-color);
		--button-active-bg-color: var(--ui-primary-pressed-color);
	}

	.primary-outline {
		--button-text-color: var(--ui-primary);
		--button-bg-color: initial;
		--button-border: 1px solid var(--ui-primary);
		--button-hover-text-color: var(--ui-primary-contrast-color);
		--button-hover-bg-color: var(--ui-primary);
		--button-active-text-color: var(--ui-primary-contrast-color);
		--button-active-bg-color: var(--ui-primary-pressed-color);
		--button-active-border: 1px solid var(--ui-primary-pressed-color);
		--button-outline-color: var(--ui-focus-color);
	}

	.primary-subtle {
		--button-text-color: var(--ui-primary);
		--button-bg-color: initial;
		--button-hover-text-color: var(--ui-primary-contrast-color);
		--button-hover-bg-color: var(--ui-primary);
		--button-active-text-color: var(--ui-primary-contrast-color);
		--button-active-bg-color: var(--ui-primary-pressed-color);
		--button-outline-color: var(--ui-focus-color);
	}

	.tertiary {
		--button-text-color: var(--ui-tertiary-contrast-color);
		--button-bg-color: var(--ui-tertiary);
		--button-hover-bg-color: var(--ui-tertiary-hover-color);
		--button-active-bg-color: var(--ui-tertiary-pressed-color);
		--button-outline-color: var(--ui-focus-color);
	}

	.tertiary-outline {
		--button-text-color: var(--ui-tertiary);
		--button-bg-color: initial;
		--button-border: 1px solid var(--ui-tertiary);
		--button-hover-text-color: var(--ui-tertiary-contrast-color);
		--button-hover-bg-color: var(--ui-tertiary);
		--button-active-text-color: var(--ui-tertiary-contrast-color);
		--button-active-bg-color: var(--ui-tertiary-pressed-color);
		--button-active-border: 1px solid var(--ui-tertiary-pressed-color);
		--button-outline-color: var(--ui-focus-color);
	}

	.tertiary-subtle {
		--button-text-color: var(--ui-tertiary);
		--button-bg-color: initial;
		--button-hover-text-color: var(--ui-tertiary-contrast-color);
		--button-hover-bg-color: var(--ui-tertiary);
		--button-active-text-color: var(--ui-tertiary-contrast-color);
		--button-active-bg-color: var(--ui-tertiary-pressed-color);
		--button-outline-color: var(--ui-focus-color);
	}

	button,
	a {
		border-color: var(--ui-primary);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.125rem;
		letter-spacing: 0.05rem;
		transition:
			color 0.15s ease-in-out,
			background-color 0.15s ease-in-out,
			border-color 0.15s ease-in-out,
			box-shadow 0.15s ease-in-out;

		color: var(--button-text-color);
		background-color: var(--button-bg-color);
		border: var(--button-border, 0);

		&:hover:not(:disabled, .is-loading, .effects-disabled) {
			color: var(--button-hover-text-color, var(--button-text-color));
			background-color: var(--button-hover-bg-color, var(--button-bg-color));
			border: var(--button-hover-border, var(--button-border, 0));
		}

		&:active:not(:disabled, .is-loading, .effects-disabled) {
			color: var(--button-active-text-color, var(--button-text-color));
			background-color: var(--button-active-bg-color, var(--button-bg-color));
			border: var(--button-active-border, var(--button-border, 0));
		}

		&:focus-visible {
			outline: solid 0.125rem var(--button-outline-color, var(--ui-focus-color));
			outline-offset: 0.125rem;
		}

		/* A loading button looks disabled but stays focusable (see `busy`) */
		&:disabled,
		&.is-loading {
			opacity: 50%;
		}
	}

	:global(.dark) {
		.secondary {
			--button-text-color: white;
			--button-active-bg-color: #333333;
		}

		.secondary-subtle {
			--button-active-bg-color: #333333;
		}

		.secondary-selected {
			--button-text-color: black;
		}

		/* --danger-bg is too dark to read on the dark page; the fill on hover keeps it */
		.danger-outline {
			--button-text-color: var(--danger-text);
			--button-border: 1px solid var(--danger-text);
		}

		.auto-subtle {
			--button-text-color: white;
			--button-hover-text-color: var(--ui-primary-contrast-color);
			--button-hover-bg-color: var(--ui-primary);
			--button-active-text-color: var(--ui-primary-contrast-color);
			--button-active-bg-color: var(--ui-primary);
			--button-outline-color: var(--ui-focus-color);
		}
	}

	/* .action-icon and .input-button are applied by ActionIcon.svelte via the class prop;
	   they must live here because the button element belongs to this component's scope */
	.action-icon {
		padding: 0.25rem;
	}

	.action-icon > div {
		display: flex;
		justify-content: center;
		align-items: center;
	}

	.input-button {
		border-top-left-radius: 0;
		border-bottom-left-radius: 0;
		padding: 0 0.5rem;
		height: 100%;
		/* rounded-l-none py-0 !px-2 min-h-[33.6px] h-full */
	}

	.button-icon {
		display: inline-flex;
		align-items: center;
		height: 100%;
	}

	.button {
		/* flex justify-center gap-x-2 */
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: auto;
		justify-content: center;
		user-select: none;
	}

	a.pui-button {
		text-decoration: none;
		display: inline-flex;
	}
</style>
