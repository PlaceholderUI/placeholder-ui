<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { SidenavItem, SidenavItemAction, SidenavSection } from '../layout/Sidenav.svelte';
	import Icon from '#lib/icon/Icon.svelte';
	import Link from './Link.svelte';
	import ActionIcon from './ActionIcon.svelte';
	import { iconChevronRight, iconX } from '#lib/icon/index.js';
	import { fade, fly } from 'svelte/transition';
	import { slide } from 'svelte/transition';

	export interface DrawerProps {
		/** Whether the drawer is open (bindable) */
		open?: boolean;
		/** Side from which the drawer slides in */
		position?: 'left' | 'right';
		/** Width of the drawer */
		width?: string;
		/** Close drawer when clicking outside */
		closeOnClickOutside?: boolean;
		/** Close drawer when pressing Escape key */
		closeOnEscape?: boolean;
		/** Auto-close on larger screens */
		closeForLargeScreens?: boolean;
		/** Breakpoint for large screen detection */
		largeScreenBreakpoint?: number;
		/** Navigation sections (for sidenav-style drawer) */
		sections?: SidenavSection[];
		/** Sections pinned to the bottom */
		bottomSections?: SidenavSection[];
		/** Title displayed in the drawer header */
		title?: string;
		/** Additional CSS classes */
		class?: string;
		/** Custom header content */
		header?: Snippet;
		/** Custom footer content */
		footer?: Snippet;
		/** Main drawer content */
		children?: Snippet;
		/** Callback when drawer closes */
		onclose?: () => void;
		/** Callback when a navigation item is clicked */
		onItemClick?: (item: SidenavItem) => void;
		/** When item action buttons are shown: on hover/focus or always visible */
		actionsVisible?: 'hover' | 'always';
		/**
		 * Accessible name for the drawer dialog. Without it the dialog is named by `title`, or by
		 * the `header` snippet's text when there is no title.
		 */
		ariaLabel?: string;
		/** Accessible name for the close button */
		closeLabel?: string;
		/** Accessible name for the navigation landmark that holds `sections` */
		navLabel?: string;
		/** Accessible name for the navigation landmark that holds `bottomSections` */
		bottomNavLabel?: string;
	}

	let {
		open = $bindable(false),
		position = 'left',
		width = '20rem',
		closeOnClickOutside = true,
		closeOnEscape = true,
		closeForLargeScreens = false,
		largeScreenBreakpoint = 1024,
		sections = [],
		bottomSections = [],
		title = '',
		class: className = '',
		header,
		footer,
		children,
		onclose,
		onItemClick,
		actionsVisible = 'hover',
		ariaLabel = undefined,
		closeLabel = 'Close drawer',
		navLabel = 'Main',
		bottomNavLabel = 'Secondary'
	}: DrawerProps = $props();

	const uid = $props.id();
	const titleId = `${uid}-title`;
	const headerId = `${uid}-header`;

	let drawerEl = $state<HTMLDivElement>();

	/** aria-label wins; else the visible title; else the header snippet's text */
	const labelledBy = $derived(
		ariaLabel ? undefined : header ? (title ? undefined : headerId) : title ? titleId : undefined
	);
	const dialogLabel = $derived(ariaLabel || (header && title ? title : undefined));

	let expandedSections: Set<string> = $state(new Set());

	function close() {
		open = false;
		onclose?.();
	}

	function handleBackdropClick() {
		if (closeOnClickOutside) {
			close();
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		// A nested popup (menu, select, ...) that handled Escape itself marks the event
		if (!open || !closeOnEscape || e.key !== 'Escape' || e.defaultPrevented) return;
		// A visible Tooltip inside the drawer closes on this Escape with its own window listener,
		// which is registered after this one: leave the key to it so only the tooltip closes
		if (drawerEl?.querySelector('[role="tooltip"]:not([data-closing])')) return;
		e.preventDefault();
		close();
	}

	/** Live regions stay outside `inert` so announcements still reach assistive tech */
	const KEEP_LIVE = '[aria-live],[role="status"],[role="alert"],[data-ui-announcer]';

	/**
	 * Makes `el` inert, or, when it holds a live region (e.g. the Toaster host around its
	 * `aria-live` section), only the parts of it that don't, so toasts stay announced and usable.
	 */
	function inertBranch(el: Element, changed: HTMLElement[]) {
		if (!(el instanceof HTMLElement) || el.inert || el.matches(KEEP_LIVE)) return;
		if (el.querySelector(KEEP_LIVE)) {
			for (const child of el.children) inertBranch(child, changed);
			return;
		}
		el.inert = true;
		changed.push(el);
	}

	/**
	 * Makes everything outside the drawer (and its backdrop) inert: every sibling of the drawer
	 * and of each of its ancestors up to <body>. Returns the elements that were changed.
	 */
	function inertOutside(node: HTMLElement): HTMLElement[] {
		const changed: HTMLElement[] = [];
		// The backdrop is rendered right before the drawer and must keep taking clicks
		const backdrop = node.previousElementSibling;
		for (let el: HTMLElement | null = node; el && el !== document.body; el = el.parentElement) {
			const parent: HTMLElement | null = el.parentElement;
			if (!parent) break;
			for (const sibling of parent.children) {
				if (
					sibling === el ||
					(sibling === backdrop && sibling.classList.contains('drawer-backdrop'))
				)
					continue;
				inertBranch(sibling, changed);
			}
		}
		return changed;
	}

	// Modal behaviour: move focus in, make the page behind inert, restore focus on close
	$effect(() => {
		if (!open || !drawerEl) return;
		const node = drawerEl;
		const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const changed = inertOutside(node);
		if (!node.contains(document.activeElement)) node.focus({ preventScroll: true });

		return () => {
			for (const el of changed) el.inert = false;
			const active = document.activeElement;
			// Only take focus back when it is still in the drawer (or was dropped on <body>)
			if (previous?.isConnected && (!active || active === document.body || node.contains(active))) {
				previous.focus({ preventScroll: true });
			}
		};
	});

	function handleWindowResize() {
		if (
			closeForLargeScreens &&
			typeof window !== 'undefined' &&
			window.innerWidth > largeScreenBreakpoint
		) {
			close();
		}
	}

	function toggleSection(itemLabel: string) {
		if (expandedSections.has(itemLabel)) {
			expandedSections.delete(itemLabel);
			expandedSections = new Set(expandedSections);
		} else {
			expandedSections.add(itemLabel);
			expandedSections = new Set(expandedSections);
		}
	}

	function isExpanded(itemLabel: string): boolean {
		return expandedSections.has(itemLabel);
	}

	function handleItemClick(item: SidenavItem, e: MouseEvent) {
		if (item.items && item.items.length > 0) {
			e.preventDefault();
			toggleSection(item.label);
		} else {
			onItemClick?.(item);
			item.onclick?.();
		}
	}

	function handleLinkClick(item: SidenavItem) {
		onItemClick?.(item);
		item.onclick?.();
	}

	function handleActionClick(action: SidenavItemAction, item: SidenavItem, e: MouseEvent) {
		// Keep the action independent of the item's own navigation/expand behaviour
		e.stopPropagation();
		action.onclick?.(item, e);
	}

	// Body scroll lock
	$effect(() => {
		if (typeof document !== 'undefined') {
			const body = document.body;
			if (open) {
				body.style.overflow = 'hidden';
			} else {
				body.style.overflow = '';
			}
			return () => {
				body.style.overflow = '';
			};
		}
	});

	const hasNavContent = $derived(sections.length > 0 || bottomSections.length > 0);
	const flyDirection = $derived(position === 'left' ? -320 : 320);
</script>

{#snippet itemActions(item: SidenavItem)}
	{#if item.actions && item.actions.length > 0}
		<span class={['nav-actions', { always: actionsVisible === 'always' }]}>
			{#each item.actions as action, index}
				<ActionIcon
					svg={action.iconSvg}
					size="0.875rem"
					variant={action.variant ?? 'secondary-subtle'}
					tooltip={action.label}
					ariaLabel={action.label ? undefined : `Action ${index + 1} for ${item.label}`}
					onclick={(e) => handleActionClick(action, item, e)}
				/>
			{/each}
		</span>
	{/if}
{/snippet}

{#snippet sectionList(sects: SidenavSection[], key: string)}
	{#each sects as section, sectionIndex}
		{#if section.title}
			<div class="section-title">{section.title}</div>
		{/if}
		<ul class="nav-list">
			{#each section.items as item, itemIndex}
				{const subListId = $derived(`${uid}-${key}-${sectionIndex}-${itemIndex}-items`)}
				{const hasChildren = $derived(!!item.items && item.items.length > 0)}
				<li class="nav-item">
					<div class={['nav-item-row', { active: item.active }]}>
						{#if item.href && !(item.items && item.items.length > 0)}
							<Link
								href={item.href}
								class="nav-link {item.active ? 'active' : ''}"
								ariaCurrent={item.active ? 'page' : undefined}
								onclick={() => handleLinkClick(item)}
							>
								{#if item.iconSvg}
									<Icon svg={item.iconSvg} size="1.25em" />
								{/if}
								<span class="nav-label">{item.label}</span>
							</Link>
						{:else}
							<button
								type="button"
								class={['nav-link', { active: item.active, 'has-children': hasChildren }]}
								aria-current={item.active ? 'true' : undefined}
								aria-expanded={hasChildren ? isExpanded(item.label) : undefined}
								aria-controls={hasChildren && isExpanded(item.label) ? subListId : undefined}
								onclick={(e) => handleItemClick(item, e)}
							>
								{#if item.iconSvg}
									<Icon svg={item.iconSvg} size="1.25em" />
								{/if}
								<span class="nav-label">{item.label}</span>
								{#if item.items && item.items.length > 0}
									<Icon
										svg={iconChevronRight}
										size="0.75em"
										class="chevron {isExpanded(item.label) ? 'expanded' : ''}"
									/>
								{/if}
							</button>
						{/if}
						{@render itemActions(item)}
					</div>
					{#if item.items && item.items.length > 0 && isExpanded(item.label)}
						<ul class="sub-nav-list" id={subListId} transition:slide={{ duration: 200 }}>
							{#each item.items as subItem}
								<li class="sub-nav-item">
									<div class={['nav-item-row', { active: subItem.active }]}>
										{#if subItem.href}
											<Link
												href={subItem.href}
												class="sub-nav-link {subItem.active ? 'active' : ''}"
												ariaCurrent={subItem.active ? 'page' : undefined}
												onclick={() => handleLinkClick(subItem)}
											>
												{#if subItem.iconSvg}
													<Icon svg={subItem.iconSvg} size="1em" />
												{/if}
												<span class="nav-label">{subItem.label}</span>
											</Link>
										{:else}
											<button
												type="button"
												class={['sub-nav-link', { active: subItem.active }]}
												aria-current={subItem.active ? 'true' : undefined}
												onclick={() => handleLinkClick(subItem)}
											>
												{#if subItem.iconSvg}
													<Icon svg={subItem.iconSvg} size="1em" />
												{/if}
												<span class="nav-label">{subItem.label}</span>
											</button>
										{/if}
										{@render itemActions(subItem)}
									</div>
								</li>
							{/each}
						</ul>
					{/if}
				</li>
			{/each}
		</ul>
	{/each}
{/snippet}

<svelte:window onresize={handleWindowResize} onkeydown={handleKeydown} />

{#if open}
	<!-- Backdrop: pointer-only; keyboard users have the close button and Escape -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="drawer-backdrop"
		transition:fade={{ duration: 200 }}
		onclick={handleBackdropClick}
		aria-hidden="true"
	></div>

	<!-- Drawer (Escape is handled on the window, so the dialog needs no key handler of its own) -->
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<div
		class={[
			`drawer ${className}`,
			{ 'drawer-left': position === 'left', 'drawer-right': position === 'right' }
		]}
		style="--drawer-width: {width};"
		transition:fly={{ x: flyDirection, duration: 250, opacity: 1 }}
		bind:this={drawerEl}
		onclick={(e) => e.stopPropagation()}
		role="dialog"
		aria-modal="true"
		aria-label={dialogLabel}
		aria-labelledby={labelledBy}
		tabindex="-1"
	>
		<!-- Header (always shown for close button) -->
		<div class="drawer-header">
			{#if header}
				<div class="drawer-header-content" id={headerId}>
					{@render header()}
				</div>
			{:else if title}
				<h2 class="drawer-title" id={titleId}>{title}</h2>
			{/if}
			<ActionIcon
				svg={iconX}
				size="1.25rem"
				variant="secondary-subtle"
				ariaLabel={closeLabel}
				onclick={close}
				class="drawer-close-btn"
			/>
		</div>

		<!-- Main content area -->
		<div class="drawer-content">
			{#if hasNavContent}
				<!-- Navigation sections -->
				<nav class="drawer-nav" aria-label={navLabel}>
					{@render sectionList(sections, 'main')}
				</nav>
			{:else if children}
				{@render children()}
			{/if}
		</div>

		<!-- Bottom sections -->
		{#if bottomSections.length > 0}
			<nav class="drawer-bottom" aria-label={bottomNavLabel}>
				{@render sectionList(bottomSections, 'bottom')}
			</nav>
		{/if}

		<!-- Footer -->
		{#if footer}
			<div class="drawer-footer">
				{@render footer()}
			</div>
		{/if}
	</div>
{/if}

<style>
	.drawer-backdrop {
		position: fixed;
		inset: 0;
		background-color: rgba(0, 0, 0, 0.5);
		z-index: 1040;
	}

	.drawer {
		position: fixed;
		top: 0;
		bottom: 0;
		display: flex;
		flex-direction: column;
		width: var(--drawer-width);
		max-width: 100vw;
		background-color: var(--paper-body-bg);
		border-right: 1px solid var(--border-color);
		z-index: 1050;
		overflow: hidden;
	}

	/* The drawer itself takes focus on open; its controls carry the visible focus rings */
	.drawer:focus {
		outline: none;
	}

	/* Wrapper only gives the header snippet an id to name the dialog by; no layout of its own */
	.drawer-header-content {
		display: contents;
	}

	.drawer-left {
		left: 0;
		border-right: 1px solid var(--border-color);
		border-left: none;
	}

	.drawer-right {
		right: 0;
		border-left: 1px solid var(--border-color);
		border-right: none;
	}

	.drawer-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.75rem 1rem;
		border-bottom: 1px solid var(--border-color);
		flex-shrink: 0;
		min-height: var(--header-height);
	}

	.drawer-title {
		margin: 0;
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--text-color);
		flex: 1;
	}

	.drawer-header :global(.drawer-close-btn) {
		flex-shrink: 0;
		margin-left: auto;
	}

	.drawer-content {
		flex: 1;
		overflow-y: auto;
		overflow-x: hidden;
	}

	.drawer-nav {
		padding: 0.5rem 0;
	}

	.drawer-bottom {
		flex-shrink: 0;
		border-top: 1px solid var(--border-color);
		padding: 0.5rem 0;
	}

	.drawer-footer {
		padding: 1rem;
		border-top: 1px solid var(--border-color);
		flex-shrink: 0;
	}

	/* Section titles trail off into a hairline rule (matches Sidenav) */
	.section-title {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 1rem 1.5rem 0.375rem;
		font-size: 0.75rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--text-muted, #6b7280);
	}

	.section-title::after {
		content: '';
		flex: 1;
		border-top: 1px solid var(--border-color);
	}

	.nav-list {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.nav-item {
		margin: 0;
	}

	/* Row wraps the nav link/button together with its action buttons. The row (not the
	   link) carries the hover/active background so it spans the full width, including the
	   action-button area. */
	.nav-item-row {
		position: relative;
		display: flex;
		align-items: center;
		margin: 0.0625rem 0.5rem;
		border: 1px solid transparent;
		border-radius: var(--ui-radius-lg);
		transition:
			background-color 0.15s ease,
			border-color 0.15s ease;
	}

	.nav-item-row :global(.nav-link),
	.nav-item-row button.nav-link,
	.nav-item-row :global(.sub-nav-link),
	.nav-item-row button.sub-nav-link {
		flex: 1;
		min-width: 0;
	}

	/* Action buttons: revealed on hover/focus by default, or always when opted in */
	.nav-actions {
		display: flex;
		align-items: center;
		gap: 0.125rem;
		flex-shrink: 0;
		padding-right: 0.5rem;
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.15s ease;
	}

	.nav-actions.always,
	.nav-item-row:hover .nav-actions,
	.nav-item-row:focus-within .nav-actions {
		opacity: 1;
		pointer-events: auto;
	}

	.nav-item :global(.nav-link),
	.nav-item button.nav-link {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		padding: 0.625rem 1rem;
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--text-color);
		background: none;
		border: none;
		text-decoration: none;
		cursor: pointer;
		transition: color 0.15s ease;
		text-align: left;
	}

	.nav-item-row:hover {
		background-color: var(--hover-bg);
	}

	/* A top-level item is "current" when it is the active page or holds the active sub-item.
	   It gets a filled pill plus a bar on the drawer's edge (matches Sidenav) */
	.nav-item > .nav-item-row.active,
	.nav-item:has(.sub-nav-item > .nav-item-row.active) > .nav-item-row {
		background-color: var(--selected-bg);
	}

	.nav-item > .nav-item-row.active::before,
	.nav-item:has(.sub-nav-item > .nav-item-row.active) > .nav-item-row::before {
		content: '';
		position: absolute;
		/* Row margin + border puts the drawer edge 0.5rem + 1px to the left */
		left: calc(-0.5rem - 1px);
		top: 0.25rem;
		bottom: 0.25rem;
		width: 3px;
		border-radius: 0 3px 3px 0;
		background-color: var(--ui-accent);
	}

	:global(.dark) .nav-item > .nav-item-row.active::before,
	:global(.dark) .nav-item:has(.sub-nav-item > .nav-item-row.active) > .nav-item-row::before {
		background-color: var(--ui-primary);
	}

	.nav-label {
		flex: 1;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.nav-link :global(.chevron) {
		transition: transform 0.2s ease;
		flex-shrink: 0;
	}

	.nav-link :global(.chevron.expanded) {
		transform: rotate(90deg);
	}

	/* Sub-items hang off a guide line that drops from the parent's icon */
	.sub-nav-list {
		list-style: none;
		margin: 0.125rem 0 0.25rem 2.125rem;
		padding: 0;
		border-left: 1px solid var(--border-color);
	}

	.sub-nav-item {
		margin: 0;
	}

	.sub-nav-item :global(.sub-nav-link),
	.sub-nav-item button.sub-nav-link {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		padding: 0.5rem 0.75rem 0.5rem 0.5rem;
		font-size: 0.8125rem;
		font-weight: 400;
		color: var(--text-color);
		background: none;
		border: none;
		text-decoration: none;
		cursor: pointer;
		transition: color 0.15s ease;
		text-align: left;
	}

	.sub-nav-item > .nav-item-row {
		margin-left: 0.625rem;
	}

	.sub-nav-item > .nav-item-row.active {
		background-color: var(--selected-bg);
		border-color: var(--selected-border);
	}

	.sub-nav-item > .nav-item-row.active :global(.sub-nav-link),
	.sub-nav-item > .nav-item-row.active button.sub-nav-link {
		font-weight: 500;
	}
</style>
