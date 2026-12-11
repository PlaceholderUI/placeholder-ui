<script lang="ts">
	import Icon from '#lib/icon/Icon.svelte';

	export interface AvatarProps {
		/** Image source URL */
		src: string;
		/**
		 * Alt text for the image. Also names the initials / icon / `?` fallbacks (exposed as
		 * `role="img"`) and, when `ariaLabel` is not set, a clickable or linked avatar.
		 * Leave empty for a purely decorative avatar.
		 */
		alt?: string;
		/** Size of the avatar in rem */
		size?: number;
		/** Initials to display when image fails to load */
		initials?: string;
		/** SVG icon to display as fallback */
		fallBackSvg?: string;
		/** Additional CSS classes */
		class?: string;
		/** URL to navigate to when avatar is clicked */
		href?: string;
		/** Background color for the avatar */
		backgroundColor?: string;
		/** Shape of the avatar */
		shape?: 'circle' | 'rounded' | 'square';
		/** Click event handler */
		onClick?: () => void;
		/**
		 * Accessible name for the button (`onClick`) or link (`href`), e.g. "Open Jane Doe's profile".
		 * Falls back to `alt`, then to the initials.
		 */
		ariaLabel?: string;
	}

	let {
		src,
		alt = '',
		initials = '',
		size = 2.5,
		class: classes = '',
		fallBackSvg,
		href,
		backgroundColor,
		shape = 'circle',
		onClick,
		ariaLabel
	}: AvatarProps = $props();

	/** Name of the fallback (initials / icon / `?`); without one the fallback is decorative */
	const fallbackName = $derived(alt || initials || undefined);
	/** Name of the button or link; when unset, its content (the image or fallback) names it */
	const interactiveName = $derived(ariaLabel || alt || undefined);

	let element = $state<HTMLElement>();
	// A clickable or linked avatar is named only by its image alt, else by its initials or nothing.
	// import.meta.env.DEV (Vite) rather than $app/environment, which SvelteKit 3 renamed
	let warned = false;
	$effect(() => {
		if (!import.meta.env.DEV || warned) return;
		if (!(onClick || href) || interactiveName) return;
		warned = true;
		console.warn(
			'Avatar: clickable or linked avatar has no accessible name' +
				(initials ? ` other than its initials ("${initials}")` : '') +
				'. Pass `ariaLabel` (or `alt`).',
			element
		);
	});

	let imgExists = $state(true);
	const sizeText = $derived(size ? `${size}rem` : '');
	const svgSizeText = $derived(size ? `${size - 1}rem` : '');
	const initialsSizeText = $derived(size ? `${size / 2}rem` : '');

	function handleError() {
		imgExists = false;
	}
</script>

{#snippet img()}
	{#if imgExists && src}
		<img
			{src}
			{alt}
			class="avatar {shape}"
			style="width: {sizeText}; height: {sizeText};"
			onerror={handleError}
		/>
	{:else if initials}
		<div
			class="avatar {shape}"
			role={fallbackName ? 'img' : undefined}
			aria-label={fallbackName}
			style="font-size: {initialsSizeText}; width: {sizeText}; height: {sizeText}; {backgroundColor
				? `background-color: ${backgroundColor};`
				: ''}"
		>
			<span aria-hidden="true">{initials}</span>
		</div>
	{:else if fallBackSvg}
		<div
			class="avatar {shape}"
			role={fallbackName ? 'img' : undefined}
			aria-label={fallbackName}
			style="width: {sizeText}; height: {sizeText}; {backgroundColor
				? `background-color: ${backgroundColor};`
				: ''}"
		>
			<Icon svg={fallBackSvg} size={svgSizeText} label="" />
		</div>
	{:else}
		<div
			class="avatar {shape}"
			role={fallbackName ? 'img' : undefined}
			aria-label={fallbackName}
			style="width: {sizeText}; height: {sizeText}; background-color: {backgroundColor
				? backgroundColor
				: '#ccc'};"
		>
			<span aria-hidden="true">?</span>
		</div>
	{/if}
{/snippet}

<div class="avatar-container {classes}">
	{#if onClick}
		<button type="button" onclick={onClick} aria-label={interactiveName} bind:this={element}>
			{@render img()}
		</button>
	{:else if href}
		<a {href} aria-label={interactiveName} bind:this={element}>
			{@render img()}
		</a>
	{:else}
		{@render img()}
	{/if}
</div>

<style>
	.avatar-container {
		display: inline-flex;
		position: relative;
	}

	.avatar-container button,
	.avatar-container a {
		display: inline-flex;
		background: none;
		border: none;
		color: black;
		padding: 0;
		transition: all 0.2s ease-in-out;
		text-decoration: none;

		.avatar {
			cursor: pointer;

			&:hover {
				background: var(--ui-primary);
				color: var(--ui-primary-contrast-color);
			}
		}

		&:hover {
			transform: scale(1.1);
		}
	}

	.avatar {
		object-fit: cover;
		background: #e8e8e8;
		display: flex;
		justify-content: center;
		align-items: center;
		transition: all 0.2s ease-in-out;
	}

	.avatar.circle {
		border-radius: 50%;
	}

	.avatar.rounded {
		border-radius: var(--ui-radius-sm);
	}

	.initials {
		display: flex;
		align-items: center;
		justify-content: center;
		/* background-color: #ccc; Fallback color for initials */
		color: #fff; /* Text color for initials */
		/* font-size: calc({size} / 2); Adjust font size based on avatar size */
		font-weight: bold;
		border-radius: 50%;
	}

	:global(.dark) {
		.avatar-container button,
		.avatar-container a {
			color: var(--text-color);

			.avatar {
				&:hover {
					background: var(--ui-accent);
					color: var(--ui-accent-contrast-color);
				}
			}
		}

		.avatar {
			background: rgb(6, 7, 9); /* Dark mode background color */
		}
	}
</style>
