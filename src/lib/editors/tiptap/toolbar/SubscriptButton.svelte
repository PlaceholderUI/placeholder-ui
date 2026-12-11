<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import ToolbarButton, { trackEditor } from './ToolbarButton.svelte';
	import { iconSubscript } from '#lib/icon/index.js';

	interface Props {
		editor: Editor;
	}

	let { editor }: Props = $props();
</script>

<ToolbarButton
	icon={iconSubscript}
	title="Subscript"
	pressed={trackEditor(editor).isActive('subscript')}
	onclick={() => editor.chain().focus().toggleSubscript().run()}
/>
