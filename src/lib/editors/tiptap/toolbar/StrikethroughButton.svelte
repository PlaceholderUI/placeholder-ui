<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import ToolbarButton, { trackEditor } from './ToolbarButton.svelte';
	import { iconStrikethrough } from '#lib/icon/index.js';

	interface Props {
		editor: Editor;
	}

	let { editor }: Props = $props();
</script>

<ToolbarButton
	icon={iconStrikethrough}
	title="Strikethrough"
	pressed={trackEditor(editor).isActive('strike')}
	onclick={() => editor.chain().focus().toggleStrike().run()}
/>
