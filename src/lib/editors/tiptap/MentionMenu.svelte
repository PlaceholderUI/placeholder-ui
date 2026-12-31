<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { announce } from '#lib/util/Announce.js';
	import { floating } from '#lib/util/Floating.js';
	import type { MentionMenuState } from './mentions.svelte.js';

	let { menu }: { menu: MentionMenuState } = $props();

	let panel: HTMLDivElement | undefined = $state();

	// Loading and no-match text, shown in the panel when there are no options
	const statusText = $derived(
		menu.visible && !menu.items.length ? (menu.loading ? 'Searching…' : menu.emptyText) : ''
	);

	// Read it through the shared live region: screen readers often skip a live region that is
	// inserted together with its text, as the panel's would be. Each query flips `loading` on
	// and off, so wait until the text settles, and don't repeat it while it stays the same.
	let lastAnnounced = '';
	$effect(() => {
		const text = statusText;
		if (!text) {
			lastAnnounced = '';
			return;
		}
		if (text === lastAnnounced) return;
		const timer = setTimeout(() => {
			lastAnnounced = text;
			announce(text);
		}, 250);
		return () => clearTimeout(timer);
	});

	// Keep the highlighted row in view while arrowing through a long list. Scrolls the panel
	// only: scrollIntoView would also scroll the page, away from the editor.
	$effect(() => {
		const index = menu.active;
		if (!menu.visible || !panel) return;
		const row = panel.querySelector<HTMLElement>(`#${menu.id}-${index}`);
		if (!row) return;
		// The fixed-position panel is the row's offsetParent
		if (row.offsetTop < panel.scrollTop) {
			panel.scrollTop = row.offsetTop;
		} else if (row.offsetTop + row.offsetHeight > panel.scrollTop + panel.clientHeight) {
			panel.scrollTop = row.offsetTop + row.offsetHeight - panel.clientHeight;
		}
	});
</script>

{#if menu.visible && menu.anchor}
	<div
		bind:this={panel}
		class="pui-mention-menu"
		{@attach fromAction(
			floating,
			() => ({ anchor: menu.anchor, placement: 'bottom-start', offset: 4 }) as const
		)}
	>
		{#if menu.items.length}
			<ul id={menu.id} role="listbox" aria-label="Suggestions">
				{#each menu.items as item, index (item.id)}
					<!-- Keyboard selection happens in the editor (aria-activedescendant points here),
					     and mousedown is cancelled so the editor keeps focus -->
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<li
						id="{menu.id}-{index}"
						role="option"
						aria-selected={index === menu.active}
						class={{ active: index === menu.active }}
						onmousedown={(event) => event.preventDefault()}
						onmousemove={() => menu.highlight(index)}
						onclick={() => menu.select(index)}
					>
						<span class="label">{item.label}</span>
						{#if item.description}
							<span class="description">{item.description}</span>
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="status">{statusText}</p>
		{/if}
	</div>
{/if}

<style>
	.pui-mention-menu {
		min-width: 12rem;
		max-width: 22rem;
		max-height: min(18rem, var(--ui-floating-max-height, 18rem));
		overflow-y: auto;
		padding: 0.25rem;
		background: var(--paper-body-bg, #fff);
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
		color: var(--text-color);
		font-family: var(--ui-font-family);
		font-size: 0.875rem;
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	li {
		display: flex;
		flex-direction: column;
		padding: 0.375rem 0.6rem;
		border-radius: var(--ui-radius-sm);
		cursor: pointer;
		user-select: none;
	}

	/* Same highlight as ContextMenu rows */
	li.active {
		background: rgba(var(--ui-primary-rgbc), 0.1);
	}

	:global(.dark) li.active {
		background: rgba(var(--ui-primary-rgbc), 0.28);
	}

	.label,
	.description {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.description {
		font-size: 0.75rem;
		color: var(--label-color, #888);
	}

	.status {
		margin: 0;
		padding: 0.375rem 0.6rem;
		color: var(--label-color, #888);
	}
</style>
