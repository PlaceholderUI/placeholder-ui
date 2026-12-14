<script lang="ts">
	import Paper from '#lib/display/Paper.svelte';
	import Switch from '#lib/form/Switch.svelte';
	import TextArea from '#lib/form/TextArea.svelte';
	import Button from '#lib/ui/Button.svelte';
	import ChatWidget from '#lib/chat/ChatWidget.svelte';
	import ChatMarkdown from '#lib/chat/ChatMarkdown.svelte';
	import { createMockChatFetch, type MockRequestLog } from './mockChatServer.js';

	let excludedFromAi = $state(false);
	let showNotice = $state(true);
	let failMessages = $state(false);
	let requests = $state<(MockRequestLog & { at: string })[]>([]);
	let navigations = $state<string[]>([]);

	const mockFetch = createMockChatFetch({
		onrequest: (entry) =>
			(requests = [{ ...entry, at: new Date().toLocaleTimeString() }, ...requests].slice(0, 12)),
		failMessages: () => failMessages
	});

	// A host's router would handle in-app addresses here; the demo only records them.
	function onnavigate(href: string): boolean {
		navigations = [href, ...navigations].slice(0, 5);
		return href.startsWith('/');
	}

	let markdown = $state(`## Try the renderer
**Bold**, *italic*, ~~struck~~ and \`code\`.

- [Safe link](/components/buttons)
- [Unsafe link](javascript:alert(1)) stays text
- <b>HTML</b> stays text too

\`\`\`js
console.log('fenced code');
\`\`\``);

	const usage = `<ChatWidget
	apiBaseUrl="https://api.example.com"
	getAuthToken={() => auth.getToken()}
	articleId={page.articleId}
	title="Assistant"
	labels={{ emptyText: 'Ask me anything about this page.' }}
	onnavigate={(href) => { if (href.startsWith('/')) { goto(href); return true; } return false; }}
>
	{#snippet notice()}This feature is in early testing.{/snippet}
</ChatWidget>`;
</script>

<div class="page-header">
	<h1>Chat Widget</h1>
	<p>
		A floating assistant chat that streams answers from a chat API, with history, full screen,
		suggested resources and feedback. The demo talks to an in-memory mock server: open it with the
		round button at the bottom right of the page.
	</p>
</div>

<div class="vstack">
	<Paper title="Live demo">
		<div class="chat-demo-controls">
			<Switch label="Show notice banner" bind:checked={showNotice} />
			<Switch label="Page excluded from AI" bind:checked={excludedFromAi} />
			<Switch label="Fail the next answers (500)" bind:checked={failMessages} />
		</div>

		<div class="chat-demo-grid">
			<div>
				<h4>Requests sent</h4>
				{#if requests.length === 0}
					<p class="chat-demo-muted">Open the chat and ask something.</p>
				{:else}
					<ul class="chat-demo-log">
						{#each requests as request, index (index)}
							<li>
								<span class="chat-demo-muted">{request.at}</span>
								<strong>{request.method}</strong>
								{request.path}
								<span class="chat-demo-muted">· {request.auth ?? 'no token'}</span>
								{#if request.body}<code>{request.body}</code>{/if}
							</li>
						{/each}
					</ul>
					<Button size="sm" variant="secondary-subtle" onclick={() => (requests = [])}>
						Clear
					</Button>
				{/if}
			</div>
			<div>
				<h4>Link clicks handed to <code>onnavigate</code></h4>
				{#if navigations.length === 0}
					<p class="chat-demo-muted">Click a link in an answer or a suggested resource.</p>
				{:else}
					<ul class="chat-demo-log">
						{#each navigations as href, index (index)}<li>{href}</li>{/each}
					</ul>
				{/if}
			</div>
		</div>
	</Paper>

	<Paper title="Markdown renderer">
		<p class="chat-demo-muted">
			<code>ChatMarkdown</code> renders the answer's markdown subset as elements, never as HTML.
		</p>
		<div class="chat-demo-grid">
			<TextArea bind:value={markdown} rows={12} aria-label="Markdown source" />
			<div class="chat-demo-preview">
				<ChatMarkdown text={markdown} onlink={(event) => event.preventDefault()} />
			</div>
		</div>
	</Paper>

	<Paper title="Usage">
		<pre class="chat-demo-code"><code>{usage}</code></pre>
		<p class="chat-demo-muted">
			The widget expects the chat API's five endpoints under <code>apiPath</code> (default
			<code>/api/chat</code>). <code>ChatController</code>, <code>ChatApi</code>,
			<code>EventStreamDecoder</code> and <code>parseChatMarkdown</code> are exported too, for hosts that
			build their own UI.
		</p>
	</Paper>
</div>

<ChatWidget
	fetch={mockFetch}
	getAuthToken={() => 'demo-token'}
	articleId="00000000-0000-0000-0000-000000000001"
	spaceId={1}
	{excludedFromAi}
	title="Assistant"
	{onnavigate}
	notice={showNotice ? notice : undefined}
/>

{#snippet notice()}This is a demo with a mock server: answers are canned.{/snippet}

<style>
	.chat-demo-controls {
		display: flex;
		flex-wrap: wrap;
		gap: 1.5rem;
		margin-bottom: 1rem;
	}

	.chat-demo-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
		gap: 1.5rem;
	}

	.chat-demo-log {
		list-style: none;
		padding: 0;
		margin: 0 0 0.75rem;
		font-size: 0.8125rem;
	}

	.chat-demo-log li {
		padding: 0.375rem 0;
		border-bottom: 1px solid var(--border-color);
		overflow-wrap: anywhere;
	}

	.chat-demo-log code {
		display: block;
		margin-top: 0.25rem;
		font-size: 0.75rem;
	}

	.chat-demo-muted {
		color: var(--label-color);
	}

	.chat-demo-preview {
		padding: 0.75rem 1rem;
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		background: var(--paper-body-bg);
	}

	.chat-demo-code {
		padding: 0.75rem;
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		background: var(--control-track-bg);
		overflow-x: auto;
		font-size: 0.8125rem;
	}
</style>
