<!-- The conversation: every question with its answer, the resources the server suggested for a question, and the
     feedback form under the last answer. Keeps its end in view while an answer streams. -->
<script module lang="ts">
	import type { ChatExchange, ChatFeedback, ChatFeedbackReason, ChatLabels } from './types.js';

	export interface ChatMessagesProps {
		/** The exchanges of the conversation shown. */
		exchanges: ChatExchange[];
		/** Every text of the conversation. */
		labels: ChatLabels;
		/** The reasons offered for an unhelpful answer. */
		reasons: readonly ChatFeedbackReason[];
		/** True when this conversation already has a verdict. */
		feedbackSent: boolean;
		/** Sends the verdict; resolves true when the server accepted it. */
		onfeedback: (feedback: ChatFeedback) => Promise<boolean>;
		/** Called for every click on a link (a citation in an answer or a suggested resource). */
		onlink: (event: MouseEvent, href: string) => void;
	}
</script>

<script lang="ts">
	import { Icon, iconMessageCircle } from '#lib/icon/index.js';
	import { promotionHref } from './links.js';
	import ChatFeedbackForm from './ChatFeedbackForm.svelte';
	import ChatMarkdown from './ChatMarkdown.svelte';

	let { exchanges, labels, reasons, feedbackSent, onfeedback, onlink }: ChatMessagesProps =
		$props();

	let list = $state<HTMLElement>();
	// The exchange whose answer the reader rated here: it keeps the thanks; a stored rating shows no form.
	let thankedKey = $state<number | null>(null);

	const last = $derived(exchanges.at(-1));
	const answeredLast = $derived(
		last !== undefined && last.assistantResponse !== '' && !last.streaming ? last : null
	);
	const showFeedback = $derived(
		answeredLast !== null && (!feedbackSent || thankedKey === answeredLast.key)
	);

	function scrollToEnd(): void {
		if (list) list.scrollTop = list.scrollHeight;
	}

	// Every change of the conversation (a new exchange, each streamed token, the feedback form) keeps the end in view.
	$effect(() => {
		void exchanges.length;
		void last?.assistantResponse;
		void last?.promotions.length;
		void showFeedback;
		scrollToEnd();
	});

	async function sendFeedback(feedback: ChatFeedback): Promise<boolean> {
		const key = answeredLast?.key ?? null;
		const accepted = await onfeedback(feedback);
		if (accepted) thankedKey = key;
		return accepted;
	}

	const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });
	function time(value: Date): string {
		return Number.isNaN(value.getTime()) ? '' : timeFormat.format(value);
	}
</script>

<div class="chat-messages" bind:this={list} role="log" aria-label={labels.messagesLabel}>
	{#if exchanges.length === 0}
		<div class="chat-empty-state">
			<Icon svg={iconMessageCircle} size="3.75rem" />
			<div class="chat-empty-state-title">{labels.emptyTitle}</div>
			<div class="chat-empty-state-text">{labels.emptyText}</div>
		</div>
	{:else}
		{#each exchanges as exchange (exchange.key)}
			{#if exchange.userMessage !== ''}
				<div class="chat-message user">
					<div class="chat-message-bubble">
						<div class="chat-message-text">{exchange.userMessage}</div>
						<div class="chat-message-time">{time(exchange.timestamp)}</div>
					</div>
				</div>
			{/if}

			{#if exchange.assistantResponse !== '' || exchange.streaming}
				<div
					class={['chat-message assistant', { 'has-promotions': exchange.promotions.length > 0 }]}
				>
					{#if exchange.promotions.length > 0}
						<div class="chat-promotions">
							<div class="chat-promotions-label">{labels.promotions}</div>
							{#each exchange.promotions as promotion, index (index)}
								{const href = $derived(promotionHref(promotion.Url))}
								{#if href !== null}
									<a class="chat-promotion-item" {href} onclick={(event) => onlink(event, href)}>
										<div class="chat-promotion-title">
											{promotion.Title ?? ''}
										</div>
										{#if promotion.BriefDescription}
											<div class="chat-promotion-description">
												{promotion.BriefDescription}
											</div>
										{/if}
									</a>
								{/if}
							{/each}
						</div>
					{/if}

					<div
						class={[
							'chat-message-bubble',
							{ 'with-feedback': showFeedback && exchange.key === answeredLast?.key }
						]}
					>
						{#if exchange.assistantResponse === ''}
							<span class="chat-typing" role="status" aria-label={labels.typing}>
								<span class="chat-typing-dot"></span>
								<span class="chat-typing-dot"></span>
								<span class="chat-typing-dot"></span>
							</span>
						{:else}
							<ChatMarkdown text={exchange.assistantResponse} {onlink} />
						{/if}
						<div class="chat-message-time">{time(exchange.timestamp)}</div>
						{#if showFeedback && exchange.key === answeredLast?.key}
							<ChatFeedbackForm
								{labels}
								{reasons}
								sent={feedbackSent}
								onsubmit={sendFeedback}
								onexpand={scrollToEnd}
							/>
						{/if}
					</div>
				</div>
			{/if}
		{/each}
	{/if}
</div>

<style>
	.chat-messages {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: 1rem;
		background: var(--chat-canvas, var(--page-bg));
		overscroll-behavior: contain;
	}

	.chat-message {
		margin-bottom: 1rem;
		display: flex;
		animation: chat-message-in 0.3s ease;
	}

	@keyframes chat-message-in {
		from {
			opacity: 0;
			transform: translateY(0.625rem);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	.chat-message.user {
		justify-content: flex-end;
	}

	.chat-message.assistant {
		justify-content: flex-start;
	}

	.chat-message.assistant.has-promotions {
		flex-direction: column;
		align-items: flex-start;
	}

	.chat-message-bubble {
		box-sizing: border-box;
		min-width: 0;
		max-width: 85%;
		padding: 0.625rem 0.875rem;
		border-radius: var(--ui-radius-lg);
		overflow-wrap: break-word;
		line-height: 1.45;
	}

	.chat-message.user .chat-message-bubble {
		background: var(--chat-primary, var(--ui-primary));
		color: var(--chat-primary-contrast, var(--ui-primary-contrast-color));
		border-bottom-right-radius: var(--ui-radius-sm);
	}

	.chat-message-text {
		white-space: pre-wrap;
	}

	.chat-message.assistant .chat-message-bubble {
		background: var(--chat-surface, var(--paper-body-bg));
		color: var(--chat-text, var(--text-color));
		border: 1px solid var(--chat-border, var(--border-color));
		border-bottom-left-radius: var(--ui-radius-sm);
		max-width: 100%;
	}

	/* The feedback form needs the row's width for its buttons. */
	.chat-message.assistant .chat-message-bubble.with-feedback {
		width: 100%;
	}

	.chat-message-time {
		font-size: 0.6875rem;
		color: var(--chat-muted, var(--label-color));
		margin-top: 0.25rem;
	}

	.chat-message.user .chat-message-time {
		text-align: right;
		color: inherit;
		opacity: 0.7;
	}

	.chat-promotions {
		margin-bottom: 0.5rem;
		padding: 0.625rem;
		background: var(--chat-promotions-bg, rgba(var(--ui-accent-rgbc), 0.15));
		border: 1px solid var(--chat-promotions-border, rgba(var(--ui-accent-rgbc), 0.6));
		border-radius: var(--ui-radius);
		max-width: 100%;
		box-sizing: border-box;
	}

	.chat-promotions-label {
		font-size: 0.6875rem;
		font-weight: 600;
		color: var(--chat-promotions-label, var(--ui-accent-text-color));
		text-transform: uppercase;
		letter-spacing: 0.03em;
		margin-bottom: 0.5rem;
	}

	.chat-promotion-item {
		display: block;
		padding: 0.5rem 0.625rem;
		background: var(--chat-surface, var(--paper-body-bg));
		border-radius: var(--ui-radius-sm);
		margin-bottom: 0.375rem;
		text-decoration: none;
		border: 1px solid var(--chat-promotions-border, rgba(var(--ui-accent-rgbc), 0.6));
		transition:
			transform 0.2s ease,
			border-color 0.2s ease;
	}

	.chat-promotion-item:last-child {
		margin-bottom: 0;
	}

	.chat-promotion-item:hover {
		border-color: var(--chat-promotions-label, var(--ui-accent-text-color));
		transform: translateX(0.25rem);
	}

	.chat-promotion-title {
		font-size: 0.8125rem;
		font-weight: 500;
		color: var(--chat-link, var(--ui-link-color));
	}

	.chat-promotion-description {
		font-size: 0.75rem;
		color: var(--chat-muted, var(--label-color));
		margin-top: 0.125rem;
		line-height: 1.4;
	}

	.chat-typing {
		display: inline-flex;
		gap: 0.25rem;
		padding: 0.25rem 0;
	}

	.chat-typing-dot {
		width: 0.5rem;
		height: 0.5rem;
		background: var(--chat-muted, var(--label-color));
		border-radius: 50%;
		animation: chat-typing 1.4s infinite;
	}

	.chat-typing-dot:nth-child(2) {
		animation-delay: 0.2s;
	}

	.chat-typing-dot:nth-child(3) {
		animation-delay: 0.4s;
	}

	@keyframes chat-typing {
		0%,
		60%,
		100% {
			transform: translateY(0);
		}
		30% {
			transform: translateY(-0.375rem);
		}
	}

	.chat-empty-state {
		text-align: center;
		padding: 2.5rem 1.25rem;
		color: var(--chat-muted, var(--label-color));
	}

	.chat-empty-state :global(svg) {
		opacity: 0.4;
		margin-bottom: 1rem;
	}

	.chat-empty-state-title {
		font-size: 1.125rem;
		font-weight: 500;
		color: var(--chat-text, var(--text-color));
		margin-bottom: 0.5rem;
	}

	@media (prefers-reduced-motion: reduce) {
		.chat-message,
		.chat-typing-dot {
			animation: none;
		}

		.chat-promotion-item {
			transition: none;
		}
	}
</style>
