import { CodeBlock, type CodeBlockOptions } from '@tiptap/extension-code-block';
import type { Editor, KeyboardShortcutCommand } from '@tiptap/core';
import { Selection } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { NodeView } from '@tiptap/pm/view';
import type { CodeBlockLanguageId } from './codeBlockLanguages.js';
import type { CodeBlockView } from './codeBlockView.js';
import './codeBlockEditor.css';

/** Configuration accepted by the `codeBlocks` prop on TipTap / TipTapBubble */
export interface CodeBlocksOptions {
	/** Languages offered in the code block language picker (default: all registered) */
	languages?: CodeBlockLanguageId[];
	/** Language applied to newly inserted code blocks (default 'javascript') */
	defaultLanguage?: CodeBlockLanguageId;
}

export interface CodeBlockEditorOptions extends CodeBlockOptions {
	/** Language ids offered in the picker; null offers every registered language */
	languages: CodeBlockLanguageId[] | null;
}

let viewModule: Promise<typeof import('./codeBlockView.js')> | undefined;

// CodeMirror and its language packages are a large download, so they load with import() the
// first time any editor renders a code block, then stay cached for every later block.
function loadCodeBlockView() {
	viewModule ??= import('./codeBlockView.js').catch((error) => {
		viewModule = undefined; // let the next block retry
		throw error;
	});
	return viewModule;
}

/**
 * Stands in for a code block until CodeMirror has loaded: shows the block's text as a plain
 * `<pre>`, keeps it in sync with the document, then hands everything over to the real
 * CodeMirror view, rendered into the same element ProseMirror already holds.
 */
class LazyCodeBlockView implements NodeView {
	dom: HTMLElement;

	private node: ProseMirrorNode;
	private editor: Editor;
	private getPos: () => number | undefined;
	private code: HTMLElement;
	private inner: CodeBlockView | undefined;
	private destroyed = false;
	// Focus requests that arrive before CodeMirror exists, replayed once it does
	private wantsSelection = false;
	private wantsFocus = false;

	constructor(
		node: ProseMirrorNode,
		editor: Editor,
		getPos: () => number | undefined,
		languageIds: CodeBlockLanguageId[] | null
	) {
		this.node = node;
		this.editor = editor;
		this.getPos = getPos;

		this.dom = document.createElement('div');
		this.dom.className = 'code-block-editor code-block-loading';
		const pre = document.createElement('pre');
		this.code = document.createElement('code');
		this.code.textContent = node.textContent;
		pre.appendChild(this.code);
		this.dom.appendChild(pre);
		this.dom.addEventListener('mousedown', () => {
			if (!this.inner) this.wantsFocus = true;
		});

		loadCodeBlockView().then(
			({ CodeBlockView }) => {
				if (this.destroyed) return;
				this.inner = new CodeBlockView(this.dom, this.node, editor, getPos, languageIds);
				this.dom.classList.remove('code-block-loading');
				this.restoreFocus();
			},
			(error) => console.error('Failed to load the code block editor', error)
		);
	}

	private restoreFocus() {
		const inner = this.inner;
		const pos = this.getPos();
		if (!inner || pos === undefined) return;

		// Only follow the selection if it is still inside this block
		const { from, to } = this.editor.state.selection;
		const start = pos + 1;
		const end = pos + this.node.nodeSize - 1;
		if (this.wantsSelection && from >= start && to <= end) {
			inner.setSelection(from - start, to - start);
		} else if (this.wantsFocus) {
			inner.selectNode();
		}
	}

	update(node: ProseMirrorNode): boolean {
		if (this.inner) return this.inner.update(node);
		if (node.type !== this.node.type) return false;
		this.node = node;
		this.code.textContent = node.textContent;
		return true;
	}

	setSelection(anchor: number, head: number) {
		if (this.inner) this.inner.setSelection(anchor, head);
		else this.wantsSelection = true;
	}

	selectNode() {
		if (this.inner) this.inner.selectNode();
		else this.wantsFocus = true;
	}

	// The placeholder isn't editable; swallowing events also stops a key press from
	// replacing the whole block while it is selected
	stopEvent() {
		return true;
	}

	ignoreMutation() {
		return true;
	}

	destroy() {
		this.destroyed = true;
		this.inner?.destroy();
	}
}

// Let arrow keys move the cursor from an adjacent textblock into a code block;
// ProseMirror can't do this itself because the block's content lives in CodeMirror.
function arrowIntoCodeBlock(direction: 'left' | 'right' | 'up' | 'down'): KeyboardShortcutCommand {
	return ({ editor }) => {
		const { state, view } = editor;
		if (!state.selection.empty || !view.endOfTextblock(direction)) return false;

		const side = direction === 'left' || direction === 'up' ? -1 : 1;
		const { $head } = state.selection;
		try {
			const nextPos = Selection.near(
				state.doc.resolve(side > 0 ? $head.after() : $head.before()),
				side
			);
			if (nextPos.$head && nextPos.$head.parent.type.name === 'codeBlock') {
				view.dispatch(state.tr.setSelection(nextPos));
				return true;
			}
		} catch {
			// selection sits at the document boundary — nothing to move into
		}
		return false;
	};
}

/**
 * CodeBlock extension whose blocks are full CodeMirror editors: syntax
 * highlighting, autocompletion, bracket matching and smart indentation, with a
 * per-block language picker. CodeMirror itself loads on demand, the first time a code block
 * is rendered. Serializes to standard
 * `<pre><code class="language-...">` HTML, so content round-trips unchanged.
 */
export const CodeBlockEditor = CodeBlock.extend<CodeBlockEditorOptions>({
	addOptions() {
		const parent = this.parent?.() ?? ({} as CodeBlockOptions);
		return {
			...parent,
			defaultLanguage: 'javascript',
			languages: null
		};
	},

	addKeyboardShortcuts() {
		return {
			...this.parent?.(),
			ArrowLeft: arrowIntoCodeBlock('left'),
			ArrowRight: arrowIntoCodeBlock('right'),
			ArrowUp: arrowIntoCodeBlock('up'),
			ArrowDown: arrowIntoCodeBlock('down')
		};
	},

	addNodeView() {
		const languageIds = this.options.languages;
		return ({ node, editor, getPos }) => new LazyCodeBlockView(node, editor, getPos, languageIds);
	}
});
