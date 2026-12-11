<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import ToolbarButton, { trackEditor } from './ToolbarButton.svelte';
	import { iconItalic } from '#lib/icon/index.js';

	interface Props {
		editor: Editor;
	}

	let { editor }: Props = $props();
</script>

<ToolbarButton
	icon={iconItalic}
	title="Italic"
	pressed={trackEditor(editor).isActive('italic')}
	onclick={() => editor.chain().focus().toggleItalic().run()}
/>
