import { Extension, type AnyExtension } from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import { BubbleMenu, type BubbleMenuOptions } from '@tiptap/extension-bubble-menu';
import Link from '@tiptap/extension-link';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import Color from '@tiptap/extension-color';
import Mention from '@tiptap/extension-mention';
// Always on, so styled <span>s in loaded or pasted HTML parse the same with or without `color`
import { TextStyle } from '@tiptap/extension-text-style';
import { Alert } from './extensions/Alert.js';
import { ClassAttribute } from './extensions/ClassAttribute.js';
import { CodeBlockEditor, type CodeBlocksOptions } from './extensions/CodeBlockEditor.js';
import { Div } from './extensions/Div.js';
import { Span } from './extensions/Span.js';
import type { CollaborationConfig } from './collaboration.js';
import type { MentionSuggestion } from './mentions.svelte.js';

/**
 * An optional part of the TipTap editors. Each feature adds its toolbar button(s) and the
 * extension behind them; leaving a feature out also removes it from the document schema, so
 * matching content in loaded or pasted HTML is dropped (a table without `table`, for example).
 * Features are bundled either way; the large optional parts (CodeMirror for code blocks and
 * the HTML view, Yjs for collaboration) load on demand instead.
 */
export type TipTapFeature =
	/** Undo and redo buttons (the keyboard shortcuts always work) */
	| 'history'
	/** Heading 1–3 buttons and heading nodes */
	| 'headings'
	| 'bold'
	| 'italic'
	| 'strike'
	/** Inline code */
	| 'code'
	| 'underline'
	/** Text colour */
	| 'color'
	/** Bullet and numbered lists */
	| 'lists'
	| 'table'
	/** Links, the link action menu, and document uploads (`onDocumentUpload`) */
	| 'link'
	| 'superscript'
	| 'subscript'
	/** Text alignment */
	| 'align'
	/** Images, including `onImageUpload` / `onImagePick` and image drop and paste */
	| 'image'
	/** Call-to-action button links; needs `link` */
	| 'button'
	| 'alert'
	/** The "Edit HTML" source view */
	| 'html';

/** Every feature, the default for TipTap and TipTapBubble. Filter it to drop a few. */
export const tipTapFeatures: readonly TipTapFeature[] = [
	'history',
	'headings',
	'bold',
	'italic',
	'strike',
	'code',
	'underline',
	'color',
	'lists',
	'table',
	'link',
	'superscript',
	'subscript',
	'align',
	'image',
	'button',
	'alert',
	'html'
];

/** The enabled features as a set, without those whose dependencies are missing */
export function resolveFeatures(features: readonly TipTapFeature[]): ReadonlySet<TipTapFeature> {
	const set = new Set(features);
	if (!set.has('link')) set.delete('button');
	return set;
}

/** A floating menu the component renders itself and TipTap positions */
export interface BubbleMenuSpec {
	/** Extension name and plugin key; unique per editor */
	name: string;
	element: HTMLElement;
	shouldShow: BubbleMenuOptions['shouldShow'];
	options?: BubbleMenuOptions['options'];
}

export interface EditorExtensionsConfig {
	features: ReadonlySet<TipTapFeature>;
	placeholder: string;
	codeBlocks: boolean | CodeBlocksOptions;
	collaboration?: CollaborationConfig;
	/** One per mention trigger; none keeps mention nodes in the document without the
	 * suggestion list */
	mentions: MentionSuggestion[];
	bubbleMenus: BubbleMenuSpec[];
	/** The caller's own extensions */
	custom: AnyExtension[];
}

/**
 * Always in the schema, so saved mentions survive an editor (or a read-only view) without
 * `mentions` set. Typing a trigger only opens suggestions when there are some.
 */
function mentionExtension(suggestions: MentionSuggestion[]): AnyExtension {
	const options = { HTMLAttributes: { class: 'editor-mention' } };
	if (!suggestions.length) {
		return Mention.extend({ addProseMirrorPlugins: () => [] }).configure(options);
	}
	return Mention.configure({ ...options, suggestions });
}

function tabHandler(codeBlocks: boolean) {
	return Extension.create({
		name: 'tabHandler',

		addKeyboardShortcuts() {
			return {
				Tab: ({ editor }) => {
					// Rich code blocks handle Tab inside CodeMirror; never replace a
					// selected code block with spaces
					if (codeBlocks && editor.isActive('codeBlock')) {
						return false;
					}
					if (editor.isActive('listItem')) {
						return editor.commands.sinkListItem('listItem');
					}
					if (editor.isActive('table')) {
						return editor.commands.goToNextCell();
					}
					return editor.commands.insertContent('    ');
				},
				'Shift-Tab': ({ editor }) => {
					if (editor.isActive('listItem')) {
						return editor.commands.liftListItem('listItem');
					}
					if (editor.isActive('table')) {
						return editor.commands.goToPreviousCell();
					}
					return false;
				}
			};
		}
	});
}

/**
 * The extension list for TipTap / TipTapBubble. Returns it directly, so the editor is created
 * on mount as before, except with `collaboration`: Yjs and the collaboration extensions load
 * with import() first, so non-collaborative editors never download them, and the list comes
 * back as a promise.
 */
export function buildEditorExtensions(
	config: EditorExtensionsConfig
): AnyExtension[] | Promise<AnyExtension[]> {
	const { features, collaboration } = config;
	const on = (feature: TipTapFeature) => (features.has(feature) ? undefined : false);

	const loaded: {
		Collaboration?: typeof import('@tiptap/extension-collaboration').default;
		CollaborationCaret?: typeof import('@tiptap/extension-collaboration-caret').CollaborationCaret;
	} = {};
	const loads: Promise<unknown>[] = [];

	if (collaboration) {
		loads.push(
			import('@tiptap/extension-collaboration').then((m) => (loaded.Collaboration = m.default)),
			import('@tiptap/extension-collaboration-caret').then(
				(m) => (loaded.CollaborationCaret = m.CollaborationCaret)
			)
		);
	}

	const assemble = (): AnyExtension[] => {
		const { Collaboration, CollaborationCaret } = loaded;
		const lists = on('lists');
		const extensions: (AnyExtension | false | undefined)[] = [
			// Div and Span must come before StarterKit to have higher priority
			Div,
			Span,
			StarterKit.configure({
				undoRedo: collaboration ? false : undefined,
				link: false,
				underline: false,
				codeBlock: config.codeBlocks ? false : undefined,
				heading: on('headings'),
				bold: on('bold'),
				italic: on('italic'),
				strike: on('strike'),
				code: on('code'),
				bulletList: lists,
				orderedList: lists,
				listItem: lists,
				listKeymap: lists
			}),
			features.has('underline') && Underline,
			TextStyle,
			features.has('color') && Color,
			Placeholder.configure({ placeholder: config.placeholder }),
			features.has('align') &&
				TextAlign.configure({ types: ['heading', 'paragraph', 'div', 'span'] }),
			features.has('link') &&
				Link.configure({
					openOnClick: false,
					enableClickSelection: true,
					HTMLAttributes: {
						class: 'editor-link',
						// Override the extension's defaults (target="_blank", rel="noopener noreferrer nofollow")
						// so links open in the same tab unless "open in new tab" is chosen.
						target: null,
						rel: null
					}
				}),
			features.has('subscript') && Subscript,
			features.has('superscript') && Superscript,
			features.has('image') && Image,
			features.has('alert') && Alert,
			mentionExtension(config.mentions),
			tabHandler(Boolean(config.codeBlocks)),
			features.has('table') && TableKit.configure({ table: { resizable: true } }),
			// Keep `class` on standard nodes/marks so classes in loaded HTML survive
			ClassAttribute,
			...config.custom
		];

		if (config.codeBlocks) {
			const codeBlocksConfig = typeof config.codeBlocks === 'object' ? config.codeBlocks : {};
			extensions.push(
				CodeBlockEditor.configure({
					languages: codeBlocksConfig.languages ?? null,
					defaultLanguage: codeBlocksConfig.defaultLanguage ?? 'javascript'
				})
			);
		}

		for (const menu of config.bubbleMenus) {
			extensions.push(
				BubbleMenu.extend({ name: menu.name }).configure({
					pluginKey: menu.name,
					element: menu.element,
					shouldShow: menu.shouldShow,
					...(menu.options && { options: menu.options })
				})
			);
		}

		if (collaboration && Collaboration && CollaborationCaret) {
			extensions.push(
				Collaboration.configure({ fragment: collaboration.fragment }),
				CollaborationCaret.configure({
					provider: collaboration.provider,
					user: collaboration.user
				})
			);
		}

		return extensions.filter((extension): extension is AnyExtension => Boolean(extension));
	};

	return loads.length ? Promise.all(loads).then(assemble) : assemble();
}
