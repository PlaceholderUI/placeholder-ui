<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import ToolbarButton from './ToolbarButton.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Button from '#lib/ui/Button.svelte';
	import { iconCode } from '#lib/icon/index.js';
	import { themeState } from '#lib/theme.svelte.js';

	interface Props {
		/** The TipTap editor whose content the HTML view shows and replaces */
		editor: Editor;
	}

	let { editor }: Props = $props();

	type CodeMirrorComponent = typeof import('../../CodeMirror.svelte').default;

	let showDialog = $state(false);
	let htmlContent = $state('');
	// CodeMirror is a large download, so it loads the first time the HTML view opens
	let CodeMirror: CodeMirrorComponent | null = $state(null);
	let loading = false;
	let loadFailed = $state(false);
	let codeMirrorRef: { getValue(): string } | undefined = $state();

	function loadCodeMirror() {
		if (CodeMirror || loading) return;
		loading = true;
		loadFailed = false;
		import('../../CodeMirror.svelte')
			.then((module) => (CodeMirror = module.default))
			.catch((error) => {
				loadFailed = true;
				console.error('Failed to load the HTML editor', error);
			})
			.finally(() => (loading = false));
	}

	const openHtmlEditor = () => {
		htmlContent = editor.getHTML();
		showDialog = true;
		loadCodeMirror();
	};

	const closeDialog = () => {
		showDialog = false;
	};

	const saveHtml = () => {
		if (codeMirrorRef) {
			const newHtml = codeMirrorRef.getValue();
			editor.commands.setContent(newHtml);
		}
		closeDialog();
	};
</script>

<ToolbarButton
	icon={iconCode}
	title="Edit HTML"
	haspopup="dialog"
	expanded={showDialog}
	onclick={openHtmlEditor}
/>

<Dialog bind:show={showDialog} title="Edit HTML" size="full" preventOverflow={false}>
	<div class="html-editor-container">
		{#if CodeMirror}
			<CodeMirror
				bind:this={codeMirrorRef}
				value={htmlContent}
				language="html"
				ariaLabel="HTML source"
				theme={themeState.isDarkMode ? 'dark' : 'light'}
				height="100%"
			/>
		{:else if loadFailed}
			<p class="load-error">The HTML editor couldn't load. Close this and try again.</p>
		{/if}
	</div>

	{#snippet footer()}
		<Button variant="secondary" onclick={closeDialog}>Cancel</Button>
		<Button onclick={saveHtml} disabled={!CodeMirror}>Save</Button>
	{/snippet}
</Dialog>

<style>
	.html-editor-container {
		width: 100%;
		/* dvh is the visible viewport on mobile; 100vh is the fallback for older browsers */
		height: calc(100vh - 12.5rem);
		height: calc(100dvh - 12.5rem);
		max-height: 37.5rem;
		min-height: 18.75rem;
	}

	.load-error {
		margin: 0;
		color: var(--text-color);
	}
</style>
