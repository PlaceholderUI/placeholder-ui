<!-- An answer of the assistant: the markdown subset of markdown.ts rendered as elements. The text is never markup,
     so nothing the model writes can add an element, an attribute or a script; a link is followed through onlink. -->
<script module lang="ts">
	export interface ChatMarkdownProps {
		/** The answer text, in the chat's markdown subset. */
		text: string;
		/** Called for every click on a link in the answer. */
		onlink: (event: MouseEvent, href: string) => void;
	}
</script>

<script lang="ts">
	import { parseChatMarkdown, type ChatInlineNode } from './markdown.js';

	let { text, onlink }: ChatMarkdownProps = $props();

	const blocks = $derived(parseChatMarkdown(text));
</script>

{#snippet inline(nodes: ChatInlineNode[])}
	{#each nodes as node, index (index)}
		{#if node.type === 'text'}{node.text}{:else if node.type === 'code'}<code>
				{node.text}
			</code>{:else if node.type === 'strong'}<strong>
				{@render inline(node.children)}
			</strong>{:else if node.type === 'em'}<em>
				{@render inline(node.children)}
			</em>{:else if node.type === 'del'}<del>
				{@render inline(node.children)}
			</del>{:else if node.type === 'link'}<a
				class="chat-link"
				href={node.href}
				onclick={(event) => onlink(event, node.href)}
			>
				{@render inline(node.children)}
			</a>{/if}
	{/each}
{/snippet}

{#snippet lines(rows: ChatInlineNode[][])}
	{#each rows as row, index (index)}{#if index > 0}<br />{/if}{@render inline(row)}{/each}
{/snippet}

<div class="chat-markdown">
	{#each blocks as block, index (index)}
		{#if block.type === 'paragraph'}
			<p>{@render lines(block.lines)}</p>
		{:else if block.type === 'heading'}
			<svelte:element this={`h${block.level}`}>
				{@render inline(block.children)}
			</svelte:element>
		{:else if block.type === 'quote'}
			<blockquote>{@render lines(block.lines)}</blockquote>
		{:else if block.type === 'list' && block.ordered}
			<ol>
				{#each block.items as item, itemIndex (itemIndex)}<li>
						{@render inline(item)}
					</li>{/each}
			</ol>
		{:else if block.type === 'list'}
			<ul>
				{#each block.items as item, itemIndex (itemIndex)}<li>
						{@render inline(item)}
					</li>{/each}
			</ul>
		{:else if block.type === 'code'}
			<pre><code class="language-{block.language}">{block.text}</code></pre>
		{/if}
	{/each}
</div>

<style>
	.chat-markdown > :first-child {
		margin-top: 0;
	}

	.chat-markdown > :last-child {
		margin-bottom: 0;
	}

	p {
		margin: 0 0 0.6em;
	}

	ul,
	ol {
		margin: 0.5rem 0;
		padding-left: 1.25rem;
	}

	li {
		margin: 0.25rem 0;
	}

	strong {
		font-weight: 600;
	}

	h1,
	h2,
	h3,
	h4,
	h5,
	h6 {
		margin: 0.75rem 0 0.5rem;
		font-weight: 600;
		line-height: 1.3;
	}

	h1 {
		font-size: 1.4em;
	}

	h2 {
		font-size: 1.25em;
	}

	h3 {
		font-size: 1.1em;
	}

	h4,
	h5,
	h6 {
		font-size: 1em;
	}

	code {
		background: var(--chat-code-bg, var(--control-track-bg));
		padding: 0.125rem 0.375rem;
		border-radius: var(--ui-radius-sm);
		font-family: var(
			--chat-code-font,
			ui-monospace,
			SFMono-Regular,
			Menlo,
			Monaco,
			Consolas,
			'Liberation Mono',
			monospace
		);
		font-size: 0.9em;
	}

	pre {
		background: var(--chat-code-bg, var(--control-track-bg));
		border: 1px solid var(--chat-border, var(--border-color));
		padding: 0.75rem;
		border-radius: var(--ui-radius);
		overflow-x: auto;
		margin: 0.5rem 0;
		font-size: 0.8125rem;
		line-height: 1.5;
	}

	pre code {
		background: transparent;
		padding: 0;
		border-radius: 0;
		font-size: 1em;
	}

	blockquote {
		border-left: 0.1875rem solid var(--chat-quote-border, var(--label-color));
		margin: 0.5rem 0;
		padding-left: 0.75rem;
		color: var(--chat-muted, var(--label-color));
		font-style: italic;
	}

	del {
		opacity: 0.7;
	}

	.chat-link {
		color: var(--chat-link, var(--ui-link-color));
		text-decoration: underline;
		transition: color 0.2s ease;
	}

	.chat-link:hover {
		color: var(--chat-link-hover, var(--ui-link-hover-color));
	}
</style>
