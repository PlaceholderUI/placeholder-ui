<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import ToolbarButton, { trackEditor } from './ToolbarButton.svelte';
	import { iconCode } from '#lib/icon/index.js';

	interface Props {
		editor: Editor;
	}

	let { editor }: Props = $props();
</script>

<ToolbarButton
	icon={iconCode}
	title="Code"
	pressed={trackEditor(editor).isActive('code')}
	onclick={() => editor.chain().focus().toggleCode().run()}
/>
