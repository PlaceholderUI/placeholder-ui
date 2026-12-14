<!-- The verdict on an answer: helpful or not, the reasons of an unhelpful one and an optional remark. Sent once per
     conversation. -->
<script module lang="ts">
	import type { ChatFeedback, ChatFeedbackReason, ChatLabels } from './types.js';

	export interface ChatFeedbackFormProps {
		/** Every text of the form. */
		labels: ChatLabels;
		/** The reasons offered for an unhelpful answer. */
		reasons: readonly ChatFeedbackReason[];
		/** True once the verdict was accepted: the form shows its thanks instead. */
		sent: boolean;
		/** Sends the verdict; resolves true when the server accepted it. */
		onsubmit: (feedback: ChatFeedback) => Promise<boolean>;
		/** Called when the form grows, so that the conversation can keep its end in view. */
		onexpand?: () => void;
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import Checkbox from '#lib/form/Checkbox.svelte';
	import TextArea from '#lib/form/TextArea.svelte';
	import { Icon, iconCheck, iconThumbDown, iconThumbUp } from '#lib/icon/index.js';
	import { CHAT_FEEDBACK_MAX_LENGTH } from './defaults.js';

	let { labels, reasons, sent, onsubmit, onexpand }: ChatFeedbackFormProps = $props();

	const uid = $props.id();

	let helpful = $state<boolean | null>(null);
	let remark = $state('');
	let chosen = $state<Record<string, boolean>>({});
	let submitting = $state(false);
	let remarkElement = $state<HTMLElement>();

	async function choose(value: boolean): Promise<void> {
		helpful = value;
		if (value) chosen = {};
		await tick();
		remarkElement?.focus();
		onexpand?.();
	}

	async function submit(): Promise<void> {
		if (helpful === null || submitting) return;
		submitting = true;
		try {
			await onsubmit({
				wasHelpful: helpful,
				feedback: remark.trim(),
				reasons: helpful ? [] : reasons.filter((reason) => chosen[reason.code]).map((r) => r.code)
			});
		} finally {
			submitting = false;
		}
	}
</script>

<div class="chat-feedback">
	{#if sent}
		<div class="chat-feedback-sent" role="status">
			<Icon svg={iconCheck} size="0.875rem" />
			{labels.feedbackThanks}
		</div>
	{:else}
		<div class="chat-feedback-buttons" role="group" aria-label={labels.feedbackLabel}>
			<Button
				size="sm"
				variant={helpful === true ? 'accent' : 'secondary'}
				svg={iconThumbUp}
				iconSize="0.875rem"
				aria-pressed={helpful === true}
				onclick={() => choose(true)}
			>
				{labels.helpful}
			</Button>
			<Button
				size="sm"
				variant={helpful === false ? 'danger-outline' : 'secondary'}
				svg={iconThumbDown}
				iconSize="0.875rem"
				aria-pressed={helpful === false}
				onclick={() => choose(false)}
			>
				{labels.notHelpful}
			</Button>
		</div>

		{#if helpful === false && reasons.length > 0}
			<div class="chat-feedback-reasons" role="group" aria-labelledby="{uid}-reasons">
				<div class="chat-feedback-reasons-title" id="{uid}-reasons">
					{labels.reasonsTitle}
				</div>
				{#each reasons as reason (reason.code)}
					<Checkbox
						label={reason.label}
						checked={chosen[reason.code] === true}
						onchange={(checked) => (chosen[reason.code] = checked)}
					/>
				{/each}
			</div>
		{/if}

		{#if helpful !== null}
			<div class="chat-feedback-text">
				<TextArea
					bind:value={remark}
					bind:textboxElement={remarkElement}
					aria-label={labels.feedbackLabel}
					placeholder={labels.feedbackPlaceholder}
					maxlength={CHAT_FEEDBACK_MAX_LENGTH}
					rows={3}
					containerClass="chat-feedback-remark"
				/>
				<Button size="sm" loading={submitting} onclick={submit}>
					{labels.feedbackSubmit}
				</Button>
			</div>
		{/if}
	{/if}
</div>

<style>
	.chat-feedback {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin-top: 0.5rem;
		padding-top: 0.5rem;
		border-top: 1px solid var(--chat-border, var(--border-color));
	}

	.chat-feedback-buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.chat-feedback-reasons {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: 0.5rem 0.625rem;
		border: 1px solid var(--chat-border, var(--border-color));
		border-radius: var(--ui-radius);
		background: var(--chat-canvas, var(--page-bg));
		font-size: 0.8125rem;
	}

	.chat-feedback-reasons-title {
		font-weight: 600;
		color: var(--chat-muted, var(--label-color));
	}

	.chat-feedback-text {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.5rem;
	}

	.chat-feedback-text :global(.chat-feedback-remark) {
		width: 100%;
	}

	.chat-feedback-sent {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		font-size: 0.8125rem;
		color: var(--chat-success, var(--ui-tertiary-text-color));
	}
</style>
