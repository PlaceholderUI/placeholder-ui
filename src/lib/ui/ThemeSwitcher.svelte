<script lang="ts">
	import { onMount } from 'svelte';
	import { setTheme, themeState } from '#lib/theme.svelte.js';
	import { announce } from '#lib/util/Announce.js';

	import sunSvg from '#lib/icon/sun.svg?raw';
	import moonSvg from '#lib/icon/moon.svg?raw';
	import sunMoonSvg from '#lib/icon/sun-moon.svg?raw';
	import ActionIcon from './ActionIcon.svelte';
	import type { ButtonVariant } from './ButtonVariant.js';

	export interface ThemeSwitcherProps {
		/** Button variant to use in light mode */
		lightVariant?: ButtonVariant;
		/** Button variant to use in dark mode */
		darkVariant?: ButtonVariant;
	}

	let { lightVariant = 'primary-subtle', darkVariant = 'accent-subtle' }: ThemeSwitcherProps =
		$props();

	const themeCycle = ['light', 'dark', 'system'] as const;

	const icons = {
		light: sunSvg,
		dark: moonSvg,
		system: sunMoonSvg
	};

	const themeNames = {
		light: 'Light',
		dark: 'Dark',
		system: 'System'
	};

	/** The theme the next press switches to */
	function nextTheme(current: (typeof themeCycle)[number]) {
		return themeCycle[(themeCycle.indexOf(current) + 1) % themeCycle.length];
	}

	// The server always renders the 'system' theme (no localStorage), but the client loads the
	// saved theme at module load. Rendering the server values until mounted keeps the hydrated
	// markup identical and avoids a hydration_html_changed warning from the {@html} icon.
	let mounted = $state(false);
	onMount(() => {
		mounted = true;
	});

	const theme = $derived(mounted ? themeState.theme : 'system');
	const isDarkMode = $derived(mounted ? themeState.isDarkMode : false);
	// The accessible name stays the same on every press; the tooltip (also the button's
	// description) gives the current theme and the one the next press switches to.
	const tooltip = $derived(
		`Theme: ${themeNames[theme]}. Switch to ${themeNames[nextTheme(theme)].toLowerCase()}`
	);

	function cycleTheme() {
		const next = nextTheme(themeState.theme);
		setTheme(next);
		// Focus stays on the button, so its updated description is not re-read: announce the change.
		announce(`Theme: ${themeNames[next]}`);
	}
</script>

<div class="theme-switcher">
	<!-- Not wrapped in {#key}: recreating the button on each press would lose keyboard focus. -->
	<ActionIcon
		variant={isDarkMode ? darkVariant : lightVariant}
		svg={icons[theme]}
		class="action-icon"
		size="1.6em"
		onclick={cycleTheme}
		ariaLabel="Change theme"
		{tooltip}
	/>
</div>

<style>
	.theme-switcher {
		display: flex;
		justify-content: flex-end;
		align-items: center;
	}
</style>
