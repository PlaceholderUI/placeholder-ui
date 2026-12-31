<!-- The chat widget: a round button at the bottom right that opens a chat window talking to a streaming chat API.
     Its state lives in ChatController; its colours come from the theme tokens through the --chat-* variables. -->
<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { ChatApiConfig } from './chatApi.js';
	import type { ChatFeedbackReason, ChatLabels } from './types.js';

	export interface ChatWidgetProps {
		/** Origin (and base path) of the chat API; empty for this origin. A trailing slash is ignored. */
		apiBaseUrl?: string;
		/** Path of the chat endpoints under apiBaseUrl. */
		apiPath?: string;
		/** The reader's access token, asked for before every request; sent as a bearer token when it gives one. */
		getAuthToken?: ChatApiConfig['getAuthToken'];
		/** The fetch to call instead of the global one, e.g. a mock server in a demo or a test. */
		fetch?: typeof fetch;
		/** The content item the reader is viewing (sent with every question as `articleId`), or null. */
		articleId?: string | null;
		/** The space of that item (recorded with a new session), or null. */
		spaceId?: number | null;
		/** True when the page is excluded from AI: the window says its content is not used. */
		excludedFromAi?: boolean;
		/** The address recorded with a new session; the browser's address by default. */
		getPageUrl?: () => string;
		/** The name in the window's header, also the window's accessible name. */
		title?: string;
		/** Texts to change; the rest keep their defaults (`defaultChatLabels`). */
		labels?: Partial<ChatLabels>;
		/** A notice under the header, e.g. that the feature is being tested. */
		notice?: Snippet;
		/** The reasons offered for an unhelpful answer; the server stores only codes it knows. */
		feedbackReasons?: readonly ChatFeedbackReason[];
		/**
		 * A plain click on a link in the chat (a citation or a suggested resource). Return true when the host handled it
		 * (e.g. moved its router there); the browser then does not follow the link.
		 */
		onnavigate?: (href: string, event: MouseEvent) => boolean;
		/**
		 * Moves the widget to the end of the application's root element, out of any transformed or clipped ancestor of
		 * the place it is declared (see portal.ts). Read once, at mount. Default true.
		 */
		portal?: boolean;
		/** Additional classes of the widget's root. */
		class?: string;
	}
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import ActionIcon from '#lib/ui/ActionIcon.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Textbox from '#lib/form/Textbox.svelte';
	import {
		Icon,
		iconAlertTriangle,
		iconEyeOff,
		iconHistory,
		iconMaximize,
		iconMessageCircle,
		iconMinimize,
		iconPlus,
		iconX
	} from '#lib/icon/index.js';
	import { ChatController } from './chatController.svelte.js';
	import { defaultChatLabels, defaultFeedbackReasons } from './defaults.js';
	import { isPlainClick } from './links.js';
	import { appRootPortal } from './portal.js';
	import ChatMessages from './ChatMessages.svelte';

	let {
		apiBaseUrl = '',
		apiPath = '/api/chat',
		getAuthToken,
		fetch: fetchImpl,
		articleId = null,
		spaceId = null,
		excludedFromAi = false,
		getPageUrl,
		title = 'Assistant',
		labels,
		notice,
		feedbackReasons = defaultFeedbackReasons,
		onnavigate,
		portal = true,
		class: classes = ''
	}: ChatWidgetProps = $props();

	// Decided once: moving the widget later would lose its place in the page.
	const lift = (node: HTMLElement) => (untrack(() => portal) ? appRootPortal(node) : undefined);

	const text = $derived<ChatLabels>({ ...defaultChatLabels, ...labels });
	const uid = $props.id();

	// The props are read at call time: a host that keeps one widget while the reader moves between pages sends the page
	// now shown with the next question.
	const chat = new ChatController({
		api: () => ({ baseUrl: apiBaseUrl, apiPath, getAuthToken, fetch: fetchImpl }),
		context: () => ({
			articleId,
			spaceId,
			pageUrl: getPageUrl ? getPageUrl() : window.location.href
		}),
		sendErrorText: () => text.sendError
	});

	$effect(() => () => chat.destroy());

	let draft = $state('');
	let input = $state<HTMLElement>();

	async function toggle(): Promise<void> {
		chat.toggle();
		if (!chat.open) return;
		await tick();
		input?.focus();
	}

	async function submit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		const question = draft;
		if (question.trim() === '' || chat.streaming) return;
		draft = '';
		const sent = await chat.send(question);
		// A question that could not start a conversation is given back to the reader.
		if (!sent && !chat.destroyed && draft === '') draft = question;
	}

	function followLink(event: MouseEvent, href: string): void {
		if (!onnavigate || !isPlainClick(event)) return;
		if (onnavigate(href, event)) event.preventDefault();
	}

	function onkeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape' && chat.fullscreen) chat.toggleFullscreen();
	}

	// In full screen the widget covers the page; a click on that backdrop (not on the window) leaves full screen.
	function onbackdrop(event: MouseEvent): void {
		if (chat.fullscreen && event.target === event.currentTarget) chat.toggleFullscreen();
	}

	const sessionTime = new Intl.DateTimeFormat(undefined, {
		dateStyle: 'short',
		timeStyle: 'short'
	});
	function sessionDate(value: string): string {
		const date = new Date(value);
		return Number.isNaN(date.getTime()) ? '' : sessionTime.format(date);
	}
</script>

<svelte:document {onkeydown} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<!-- The backdrop click mirrors Escape, which the document listener above handles for the keyboard. -->
<div
	class={[`chat-root ${classes}`, { fullscreen: chat.fullscreen }]}
	onclick={onbackdrop}
	{@attach lift}
>
	<section
		id="{uid}-window"
		class={['chat-window', { open: chat.open }]}
		aria-label={title}
		inert={!chat.open}
	>
		<div class="chat-header">
			<div class="chat-header-title">{title}</div>
			<div class="chat-header-actions" role="group" aria-label={title}>
				<ActionIcon
					variant="primary"
					svg={iconPlus}
					tooltip={text.newChat}
					onclick={() => chat.startNewChat()}
				/>
				<ActionIcon
					variant="primary"
					svg={iconHistory}
					tooltip={text.history}
					aria-expanded={chat.showingSessions}
					aria-controls="{uid}-sessions"
					onclick={() => chat.toggleSessions()}
				/>
				<ActionIcon
					variant="primary"
					svg={chat.fullscreen ? iconMinimize : iconMaximize}
					tooltip={chat.fullscreen ? text.exitFullscreen : text.fullscreen}
					aria-pressed={chat.fullscreen}
					onclick={() => chat.toggleFullscreen()}
				/>
				<ActionIcon
					variant="primary"
					svg={iconX}
					tooltip={text.close}
					onclick={() => chat.close()}
				/>
			</div>
		</div>

		{#if chat.showingSessions}
			<div class="chat-sessions" id="{uid}-sessions" role="group" aria-label={text.sessionsLabel}>
				{#if chat.sessions !== null && chat.sessions.length === 0}
					<div class="chat-sessions-empty">{text.noSessions}</div>
				{:else if chat.sessions !== null}
					{#each chat.sessions as session (session.id)}
						<Button
							variant="auto-subtle"
							class="chat-session"
							aria-current={session.id === chat.sessionId ? 'true' : undefined}
							onclick={() => chat.loadSession(session.id)}
						>
							<span class="chat-session-text">
								<span class="chat-session-title">{session.title ?? ''}</span>
								<span class="chat-session-date">
									{sessionDate(session.lastMessageDate)}
								</span>
							</span>
						</Button>
					{/each}
				{/if}
			</div>
		{/if}

		{#if notice}
			<div class="chat-banner chat-banner-notice" role="status">
				<Icon svg={iconAlertTriangle} size="1rem" />
				<span>{@render notice()}</span>
			</div>
		{/if}

		{#if excludedFromAi}
			<div class="chat-banner chat-banner-excluded" role="status">
				<Icon svg={iconEyeOff} size="1rem" />
				<span><strong>{text.excludedTitle}</strong> {text.excludedText}</span>
			</div>
		{/if}

		<ChatMessages
			exchanges={chat.exchanges}
			labels={text}
			reasons={feedbackReasons}
			feedbackSent={chat.feedbackSent}
			onfeedback={(feedback) => chat.submitFeedback(feedback)}
			onlink={followLink}
		/>

		<form class="chat-composer" onsubmit={submit}>
			<Textbox
				bind:value={draft}
				bind:textboxElement={input}
				aria-label={text.inputLabel}
				placeholder={text.inputPlaceholder}
				autocomplete="off"
				containerClass="chat-composer-input"
			/>
			<Button type="submit" disabled={chat.streaming}>{text.send}</Button>
		</form>
	</section>

	{#if !chat.fullscreen}
		<ActionIcon
			variant="primary"
			class="chat-toggle"
			size="1.875rem"
			svg={iconMessageCircle}
			tooltip={chat.open ? text.close : text.openChat}
			aria-expanded={chat.open}
			aria-controls="{uid}-window"
			onclick={toggle}
		/>
	{/if}
</div>

<style>
	/* Every colour of the chat reads a --chat-* variable that falls back to a theme token, so the parts also work
	   outside the widget. Set any of them on the widget (via `class`) to restyle one instance: --chat-primary,
	   --chat-primary-contrast, --chat-surface, --chat-canvas, --chat-text, --chat-muted, --chat-border, --chat-link,
	   --chat-link-hover, --chat-success, --chat-code-bg, --chat-code-font, --chat-quote-border, --chat-promotions-bg,
	   --chat-promotions-border, --chat-promotions-label and the banner colours below. */
	.chat-root {
		/* Status colours, as Alert's warning and danger variants. */
		--chat-notice-bg: #fff3cd;
		--chat-notice-border: #ffe69c;
		--chat-notice-text: #664d03;
		--chat-excluded-bg: #f8d7da;
		--chat-excluded-border: #f1aeb5;
		--chat-excluded-text: #58151c;

		position: fixed;
		bottom: 1.25rem;
		right: 1.25rem;
		z-index: 9999;
		color: var(--chat-text, var(--text-color));
	}

	:global(.dark) .chat-root {
		--chat-notice-bg: #332701;
		--chat-notice-border: #997404;
		--chat-notice-text: #fff3cd;
		--chat-excluded-bg: #2c0b0e;
		--chat-excluded-border: #842029;
		--chat-excluded-text: #ea868f;
	}

	.chat-root :global(.chat-toggle) {
		width: 3.75rem;
		height: 3.75rem;
		border-radius: 50%;
		box-shadow:
			0 4px 6px rgba(0, 0, 0, 0.1),
			0 2px 4px rgba(0, 0, 0, 0.06);
		transition:
			transform 0.3s ease,
			box-shadow 0.3s ease;
	}

	.chat-root :global(.chat-toggle:hover) {
		transform: scale(1.1);
		box-shadow:
			0 10px 15px rgba(0, 0, 0, 0.15),
			0 4px 6px rgba(0, 0, 0, 0.1);
	}

	.chat-window {
		position: fixed;
		bottom: 5.625rem;
		right: 1.25rem;
		width: 27rem;
		height: 40rem;
		max-height: calc(100vh - 6.875rem);
		background: var(--chat-surface, var(--paper-body-bg));
		border: 1px solid var(--chat-border, var(--border-color));
		border-radius: var(--ui-radius-lg);
		box-shadow:
			0 20px 25px rgba(0, 0, 0, 0.15),
			0 10px 10px rgba(0, 0, 0, 0.1);
		display: flex;
		flex-direction: column;
		overflow: hidden;
		opacity: 0;
		transform: translateY(1.25rem);
		pointer-events: none;
		transition:
			opacity 0.3s ease,
			transform 0.3s ease;
		z-index: 9998;
	}

	.chat-window.open {
		opacity: 1;
		transform: none;
		pointer-events: auto;
	}

	.chat-header {
		background: var(--chat-primary, var(--ui-primary));
		color: var(--chat-primary-contrast, var(--ui-primary-contrast-color));
		padding: 0.75rem 0.75rem 0.75rem 1.25rem;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
	}

	.chat-header-title {
		font-size: 1.125rem;
		font-weight: 600;
	}

	.chat-header-actions {
		display: flex;
		gap: 0.25rem;
	}

	.chat-sessions {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
		background: var(--chat-canvas, var(--page-bg));
		padding: 0.75rem;
		border-bottom: 1px solid var(--chat-border, var(--border-color));
		max-height: 11.25rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	.chat-sessions :global(.chat-session) {
		width: 100%;
		flex-shrink: 0;
	}

	.chat-session-text {
		display: flex;
		flex-direction: column;
		width: 100%;
		text-align: left;
	}

	.chat-session-title {
		font-weight: 500;
	}

	.chat-session-date,
	.chat-sessions-empty {
		font-size: 0.75rem;
		color: var(--chat-muted, var(--label-color));
	}

	.chat-banner {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		padding: 0.625rem 1rem;
		font-size: 0.8125rem;
		line-height: 1.4;
	}

	.chat-banner :global(svg) {
		flex-shrink: 0;
		margin-top: 0.0625rem;
	}

	.chat-banner-notice {
		background: var(--chat-notice-bg);
		border-bottom: 1px solid var(--chat-notice-border);
		color: var(--chat-notice-text);
	}

	.chat-banner-excluded {
		background: var(--chat-excluded-bg);
		border-bottom: 1px solid var(--chat-excluded-border);
		color: var(--chat-excluded-text);
	}

	.chat-composer {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.75rem;
		background: var(--chat-surface, var(--paper-body-bg));
		border-top: 1px solid var(--chat-border, var(--border-color));
	}

	.chat-composer :global(.chat-composer-input) {
		flex: 1;
		min-width: 0;
		margin: 0;
	}

	/* Full screen: the widget covers the page with a backdrop and centres a large window. */
	.chat-root.fullscreen {
		inset: 0;
		z-index: 99999;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(0, 0, 0, 0.5);
		animation: chat-fade-in 0.3s ease;
	}

	:global(.dark) .chat-root.fullscreen {
		background: rgba(0, 0, 0, 0.8);
	}

	.chat-root.fullscreen .chat-window {
		position: relative;
		inset: auto;
		width: 90vw;
		height: 90vh;
		max-width: 75rem;
		max-height: 56.25rem;
	}

	@keyframes chat-fade-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	@media (max-width: 480px) {
		.chat-window {
			width: calc(100vw - 1.25rem);
			height: calc(100vh - 6.25rem);
			max-height: none;
			right: 0.625rem;
			bottom: 5rem;
		}

		.chat-root :global(.chat-toggle) {
			width: 3.125rem;
			height: 3.125rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.chat-window,
		.chat-root.fullscreen,
		.chat-root :global(.chat-toggle) {
			transition: none;
			animation: none;
		}
	}
</style>
