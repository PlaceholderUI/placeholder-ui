<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import ToolbarButton, { trackEditor } from './ToolbarButton.svelte';
	import { iconSuperscript } from '#lib/icon/index.js';

	interface Props {
		editor: Editor;
	}

	let { editor }: Props = $props();
</script>

<ToolbarButton
	icon={iconSuperscript}
	title="Superscript"
	pressed={trackEditor(editor).isActive('superscript')}
	onclick={() => editor.chain().focus().toggleSuperscript().run()}
/>
