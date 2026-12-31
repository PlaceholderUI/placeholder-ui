<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { onMount, onDestroy, untrack } from 'svelte';
	import { rovingFocus } from '#lib/util/RovingFocus.js';
	import { useDialogEvents } from '#lib/ui/DialogEvents.svelte.js';
	import { Editor, type AnyExtension, type FocusPosition } from '@tiptap/core';
	import type { CodeBlocksOptions } from './extensions/CodeBlockEditor.js';
	import type { CollaborationConfig } from './collaboration.js';
	import {
		collectMentions,
		MentionMenuState,
		type MentionedItem,
		type MentionsConfig
	} from './mentions.svelte.js';
	import MentionMenu from './MentionMenu.svelte';
	import {
		buildEditorExtensions,
		resolveFeatures,
		tipTapFeatures,
		type TipTapFeature
	} from './features.js';
	import type { ImageAsset } from '#lib/models/ImageAsset.js';
	import FormGroup from '#lib/form/FormGroup.svelte';
	import LinkActionMenu from './LinkActionMenu.svelte';
	import UndoButton from './toolbar/UndoButton.svelte';
	import RedoButton from './toolbar/RedoButton.svelte';
	import HeadingButton from './toolbar/HeadingButton.svelte';
	import BulletListButton from './toolbar/BulletListButton.svelte';
	import OrderedListButton from './toolbar/OrderedListButton.svelte';
	import BoldButton from './toolbar/BoldButton.svelte';
	import ItalicButton from './toolbar/ItalicButton.svelte';
	import StrikethroughButton from './toolbar/StrikethroughButton.svelte';
	import CodeButton from './toolbar/CodeButton.svelte';
	import UnderlineButton from './toolbar/UnderlineButton.svelte';
	import ColorButton from './toolbar/ColorButton.svelte';
	import LinkButton from './toolbar/LinkButton.svelte';
	import ButtonLinkButton from './toolbar/ButtonLinkButton.svelte';
	import SuperscriptButton from './toolbar/SuperscriptButton.svelte';
	import SubscriptButton from './toolbar/SubscriptButton.svelte';
	import AlignLeftButton from './toolbar/AlignLeftButton.svelte';
	import AlignCenterButton from './toolbar/AlignCenterButton.svelte';
	import AlignRightButton from './toolbar/AlignRightButton.svelte';
	import AlignJustifyButton from './toolbar/AlignJustifyButton.svelte';
	import ImageButton from './toolbar/ImageButton.svelte';
	import AlertButton from './toolbar/AlertButton.svelte';
	import HtmlButton from './toolbar/HtmlButton.svelte';
	import DocumentButton from './toolbar/DocumentButton.svelte';
	import TableButton from './toolbar/TableButton.svelte';
	import CodeBlockButton from './toolbar/CodeBlockButton.svelte';

	/** Result returned from a document upload: the link text and its destination URL */
	export interface DocumentUploadResult {
		/** Visible link text inserted into the editor */
		label: string;
		/** Destination URL the hyperlink points to */
		url: string;
	}

	/** Image chosen from the app's own picker (media library, asset browser, ...) */
	export interface ImagePickResult {
		/** Image URL inserted as the `src` */
		src: string;
		/** Alternative text for the image */
		alt?: string;
		/** Title (tooltip) for the image */
		title?: string;
	}

	export interface TipTapProps {
		/** HTML content value (bindable). Ignored when collaboration is enabled. */
		value?: string;
		/** Label text displayed above the editor (also the editor's accessible name) */
		label?: string;
		/** Accessible name for the editor when there is no visible `label` */
		ariaLabel?: string;
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/** CSS classes for the FormGroup wrapper */
		groupClass?: string;
		/** Tooltip text on hover */
		tooltipText?: string;
		/** Position of the tooltip */
		tooltipLocation?: 'top' | 'bottom' | 'left' | 'right';
		/** Enable editing mode */
		editable?: boolean;
		/** Placeholder text when editor is empty */
		placeholder?: string;
		/** Auto-focus the editor on mount. `true` places the cursor at the start; pass
		 * 'end', 'all' or a document position to choose where. Ignored when not editable. */
		autofocus?: FocusPosition;
		/** Auto-focus the editor every time the parent Dialog opens */
		autofocusDialog?: boolean;
		/** Additional CSS classes */
		class?: string;
		/** Async handler for image uploads, returns URL or null */
		onImageUpload?: (file: File) => Promise<string | null>;
		/** Async handler for choosing an existing image. The app opens its own picker
		 * (e.g. `ImagePickerDialog`'s `pick()`) and resolves with the chosen image, as an
		 * `ImageAsset` or `{ src, alt?, title? }`, which is inserted at the cursor. Resolve
		 * null to cancel. With `onImageUpload` also set, the image button offers both. */
		onImagePick?: () => Promise<ImagePickResult | ImageAsset | null>;
		/** Async handler for document uploads. The app uploads the file and returns the
		 * link label and URL, which are inserted as a hyperlink. Returns null to cancel. */
		onDocumentUpload?: (file: File) => Promise<DocumentUploadResult | null>;
		/** Callback when content changes */
		onUpdate?: (html: string) => void;
		/** Opt-in real-time collaboration config. When provided, content syncs via Yjs. Yjs and
		 * the collaboration extensions are only downloaded when this is set. */
		collaboration?: CollaborationConfig;
		/** Opt-in rich code blocks: CodeMirror-powered editing with syntax highlighting,
		 * autocompletion and a per-block language picker. Pass true for all languages
		 * or a config to narrow the offered languages and set the default. CodeMirror is only
		 * downloaded once a code block is shown. */
		codeBlocks?: boolean | CodeBlocksOptions;
		/** Toolbar buttons and the extensions behind them (default: all, `tipTapFeatures`).
		 * Leaving features out also drops that kind of content from the document, e.g.
		 * `['bold', 'italic', 'link']` for a simple text field. Read when the editor is created. */
		features?: readonly TipTapFeature[];
		/** Additional TipTap extensions to register with the editor */
		extensions?: AnyExtension[];
		/** Opt-in mentions: typing the trigger character (`@` by default) opens a list of
		 * suggestions from `items`, and the chosen item is saved as
		 * `<span data-type="mention" data-id="…" data-label="…">@Label</span>`. Pass an array
		 * for several triggers (`@` people, `#` tags). Read when the editor is created. */
		mentions?: MentionsConfig;
	}

	let {
		value = $bindable(''),
		label = '',
		ariaLabel = undefined,
		required = false,
		groupClass = '',
		tooltipText = undefined,
		tooltipLocation = 'top',
		editable = true,
		placeholder = 'Start typing...',
		autofocus = false,
		autofocusDialog = false,
		class: className = '',
		onImageUpload,
		onImagePick,
		onDocumentUpload,
		onUpdate,
		collaboration,
		codeBlocks = false,
		features = tipTapFeatures,
		extensions: customExtensions = [],
		mentions
	}: TipTapProps = $props();

	const uid = $props.id();
	const enabled = $derived(resolveFeatures(features));
	const toolbarLabel = $derived(
		label || ariaLabel ? `${label || ariaLabel} formatting` : 'Formatting'
	);
	const mentionMenu = new MentionMenuState();
	const canUploadImages = $derived(Boolean(onImageUpload) && enabled.has('image'));
	const hasImageButton = $derived(Boolean(onImageUpload || onImagePick) && enabled.has('image'));
	const hasDocumentButton = $derived(Boolean(onDocumentUpload) && enabled.has('link'));
	const hasFormatting = $derived(
		Boolean(codeBlocks) ||
			(['bold', 'italic', 'strike', 'code', 'underline', 'color'] as const).some((f) =>
				enabled.has(f)
			)
	);
	const hasToolbar = $derived(enabled.size > 0 || Boolean(codeBlocks));

	let element: HTMLElement | undefined = $state();
	let linkBubbleMenuElement: HTMLDivElement | undefined = $state();
	let editorState: { editor: Editor | null } = $state({ editor: null });
	let isDragging = $state(false);
	let loadFailed = $state(false);
	let destroyed = false;
	// Calls made before the editor exists (its extensions may still be loading)
	const pending: ((editor: Editor) => void)[] = [];

	// Handle dropped files
	async function handleDrop(event: DragEvent) {
		if (!onImageUpload || !canUploadImages || !editorState.editor) return;

		event.preventDefault();
		isDragging = false;

		const files = event.dataTransfer?.files;
		if (!files?.length) return;

		for (const file of files) {
			if (file.type.startsWith('image/')) {
				const imageUrl = await onImageUpload(file);
				if (imageUrl) {
					editorState.editor.chain().focus().setImage({ src: imageUrl }).run();
				}
			}
		}
	}

	// Handle drag over
	function handleDragOver(event: DragEvent) {
		if (!canUploadImages) return;
		event.preventDefault();
		isDragging = true;
	}

	// Handle drag leave
	function handleDragLeave(event: DragEvent) {
		if (!canUploadImages) return;
		// Only set to false if we're leaving the container entirely
		const relatedTarget = event.relatedTarget as Node | null;
		if (!element?.contains(relatedTarget)) {
			isDragging = false;
		}
	}

	// Handle paste events
	async function handlePaste(event: ClipboardEvent) {
		if (!onImageUpload || !canUploadImages || !editorState.editor) return;

		const items = event.clipboardData?.items;
		if (!items) return;

		for (const item of items) {
			if (item.type.startsWith('image/')) {
				event.preventDefault();
				const file = item.getAsFile();
				if (file) {
					const imageUrl = await onImageUpload(file);
					if (imageUrl) {
						editorState.editor.chain().focus().setImage({ src: imageUrl }).run();
					}
				}
				break;
			}
		}
	}

	// Strip color declarations from inline styles in pasted HTML so pasted text
	// inherits the editor's colours instead of carrying over the source colours.
	function stripPastedColors(html: string): string {
		if (typeof window === 'undefined') return html;

		const container = document.createElement('div');
		container.innerHTML = html;

		container.querySelectorAll<HTMLElement>('[style]').forEach((el) => {
			const cleaned = el.style.cssText
				.split(';')
				.map((decl) => decl.trim())
				.filter((decl) => {
					if (!decl) return false;
					const prop = decl.slice(0, decl.indexOf(':')).trim().toLowerCase();
					return prop !== 'color' && prop !== '-webkit-text-fill-color';
				})
				.join('; ');

			if (cleaned) {
				el.setAttribute('style', cleaned);
			} else {
				el.removeAttribute('style');
			}
		});

		// Drop legacy <font color> attributes as well.
		container.querySelectorAll('font[color]').forEach((el) => el.removeAttribute('color'));

		return container.innerHTML;
	}

	function handleEditorClick(event: MouseEvent) {
		const target = event.target as HTMLElement | null;
		const link = target?.closest('a');

		if (!link || !element?.contains(link)) {
			return;
		}

		event.preventDefault();

		const position = editorState.editor?.view.posAtCoords({
			left: event.clientX,
			top: event.clientY
		});

		if (position) {
			editorState.editor?.chain().setTextSelection(position.pos).extendMarkRange('link').run();
		}
	}

	// ARIA on the editable element. ProseMirror merges these with its own attributes and
	// only touches the keys it set, so the mention menu's combobox attributes are kept.
	function editorAttributes(): Record<string, string> {
		const attributes: Record<string, string> = { 'aria-multiline': 'true' };
		if (label) attributes['aria-labelledby'] = `${uid}-label`;
		else if (ariaLabel) attributes['aria-label'] = ariaLabel;
		if (required) attributes['aria-required'] = 'true';
		if (!editable) attributes['aria-readonly'] = 'true';
		return attributes;
	}

	// The ARIA the view last rendered, so the sync effect below only refreshes on a change
	let appliedAttributes = '';

	function createEditor(extensions: AnyExtension[]) {
		if (destroyed || !element) return;

		appliedAttributes = JSON.stringify(editorAttributes());
		const editor = new Editor({
			element: element,
			extensions,
			content: collaboration ? undefined : value,
			editable: editable,
			autofocus: editable ? autofocus : false,
			editorProps: {
				attributes: () => editorAttributes(),
				transformPastedHTML: stripPastedColors
			},
			onTransaction: ({ editor }) => {
				// Trigger reactivity
				editorState = { editor };
			},
			onUpdate: ({ editor }) => {
				const html = editor.getHTML();
				value = html;
				if (onUpdate) {
					onUpdate(html);
				}
			}
		});
		editorState.editor = editor;

		element.addEventListener('click', handleEditorClick, true);
		// Add paste event listener for image paste support
		element.addEventListener('paste', handlePaste as unknown as EventListener);

		for (const run of pending.splice(0)) run(editor);
	}

	onMount(() => {
		const extensions = buildEditorExtensions({
			features: enabled,
			placeholder,
			codeBlocks,
			collaboration,
			custom: customExtensions,
			mentions: mentionMenu.suggestions(mentions),
			bubbleMenus: linkBubbleMenuElement
				? [
						{
							name: 'linkActionBubbleMenu',
							element: linkBubbleMenuElement,
							shouldShow: ({ editor }) => Boolean(editor.getAttributes('link').href),
							options: { placement: 'top', offset: 8 }
						}
					]
				: []
		});

		if (Array.isArray(extensions)) {
			createEditor(extensions);
		} else {
			extensions.then(createEditor, (error) => {
				loadFailed = true;
				console.error('TipTap: failed to load editor extensions', error);
			});
		}
	});

	// Keep the editor's editable state and ARIA in step with the props. This avoids
	// editor.setOptions/setEditable: they reset the view's props from editorProps and drop
	// the transformPastedHTML hooks composed from the extensions. The editable plugin and
	// the attributes function read their values on every view update, so an empty
	// setProps re-applies both without touching the other props or emitting an update.
	$effect(() => {
		const editor = editorState.editor;
		const shouldEdit = editable;
		const attributes = JSON.stringify(editorAttributes());
		if (!editor || editor.isDestroyed) return;
		untrack(() => {
			if (editor.options.editable === shouldEdit && attributes === appliedAttributes) return;
			editor.options.editable = shouldEdit;
			appliedAttributes = attributes;
			editor.view.setProps({});
		});
	});

	// Content inside a Dialog mounts while it is closed, so the mount-time autofocus
	// can't take; focus again once the dialog is showing
	useDialogEvents({
		onFirstOpen: () => {
			if (!editable) return;
			if (autofocus !== false && autofocus !== null && !autofocusDialog) focus(autofocus);
		},
		onOpen: () => {
			if (editable && autofocusDialog) focus(autofocus || true);
		}
	});

	onDestroy(() => {
		destroyed = true;
		element?.removeEventListener('click', handleEditorClick, true);
		element?.removeEventListener('paste', handlePaste as unknown as EventListener);
		editorState.editor?.destroy();
	});

	// Runs now, or as soon as the editor has been created
	function withEditor(run: (editor: Editor) => void) {
		const editor = editorState.editor;
		if (!editor) pending.push(run);
		else if (!editor.isDestroyed) run(editor);
	}

	// Public API methods
	export function getHTML(): string {
		const editor = editorState.editor;
		if (!editor) return collaboration ? '' : value;
		if (editor.isDestroyed) return '';
		return editor.getHTML();
	}

	export function getJSON(): object {
		const editor = editorState.editor;
		if (!editor || editor.isDestroyed) return {};
		return editor.getJSON();
	}

	/** The mentions in the document, in order, each listed once */
	export function getMentions(): MentionedItem[] {
		const editor = editorState.editor;
		if (!editor || editor.isDestroyed) return [];
		return collectMentions(editor.state.doc);
	}

	export function setContent(html: string) {
		withEditor((editor) => editor.commands.setContent(html));
	}

	export function clear() {
		withEditor((editor) => editor.commands.clearContent());
	}

	export function focus(position?: FocusPosition) {
		withEditor((editor) => editor.commands.focus(position));
	}
</script>

<FormGroup
	id={uid}
	labelFor={false}
	{label}
	{required}
	class={groupClass}
	{tooltipLocation}
	{tooltipText}
>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class={[`editor-container ${className}`, { dragging: isDragging }]}
		ondragover={handleDragOver}
		ondragleave={handleDragLeave}
		ondrop={handleDrop}
	>
		{#if editable && hasToolbar}
			<div
				class="toolbar"
				role="toolbar"
				aria-label={toolbarLabel}
				{@attach fromAction(rovingFocus, () => ({ items: '.toolbar-button', activeSelector: '' }))}
			>
				{#if editorState.editor}
					{const editor = $derived(editorState.editor)}
					{#if enabled.has('history')}
						<div class="toolbar-group">
							<UndoButton {editor} />
							<RedoButton {editor} />
						</div>
					{/if}

					{#if enabled.has('headings')}
						<div class="toolbar-divider"></div>
						<div class="toolbar-group">
							<HeadingButton {editor} level={1} />
							<HeadingButton {editor} level={2} />
							<HeadingButton {editor} level={3} />
						</div>
					{/if}

					{#if hasFormatting}
						<div class="toolbar-divider"></div>
						<div class="toolbar-group">
							{#if enabled.has('bold')}<BoldButton {editor} />{/if}
							{#if enabled.has('italic')}<ItalicButton {editor} />{/if}
							{#if enabled.has('strike')}<StrikethroughButton {editor} />{/if}
							{#if enabled.has('code')}<CodeButton {editor} />{/if}
							{#if codeBlocks}<CodeBlockButton {editor} />{/if}
							{#if enabled.has('underline')}<UnderlineButton {editor} />{/if}
							{#if enabled.has('color')}<ColorButton {editor} />{/if}
						</div>
					{/if}

					{#if enabled.has('lists')}
						<div class="toolbar-divider"></div>
						<div class="toolbar-group">
							<BulletListButton {editor} />
							<OrderedListButton {editor} />
						</div>
					{/if}

					{#if enabled.has('table')}
						<div class="toolbar-divider"></div>
						<div class="toolbar-group">
							<TableButton {editor} />
						</div>
					{/if}

					{#if enabled.has('link') || enabled.has('superscript') || enabled.has('subscript')}
						<div class="toolbar-divider"></div>
						<div class="toolbar-group">
							{#if enabled.has('link')}<LinkButton {editor} />{/if}
							{#if enabled.has('superscript')}<SuperscriptButton {editor} />{/if}
							{#if enabled.has('subscript')}<SubscriptButton {editor} />{/if}
						</div>
					{/if}

					{#if enabled.has('align')}
						<div class="toolbar-divider"></div>
						<div class="toolbar-group">
							<AlignLeftButton {editor} />
							<AlignCenterButton {editor} />
							<AlignRightButton {editor} />
							<AlignJustifyButton {editor} />
						</div>
					{/if}

					{#if hasImageButton || hasDocumentButton}
						<div class="toolbar-divider"></div>
						<div class="toolbar-group">
							{#if hasImageButton}
								<ImageButton {editor} {onImageUpload} {onImagePick} />
							{/if}
							{#if hasDocumentButton}
								<DocumentButton {editor} {onDocumentUpload} />
							{/if}
						</div>
					{/if}

					{#if enabled.has('button') || enabled.has('alert')}
						<div class="toolbar-divider"></div>
						<div class="toolbar-group">
							{#if enabled.has('button')}<ButtonLinkButton {editor} />{/if}
							{#if enabled.has('alert')}<AlertButton {editor} />{/if}
						</div>
					{/if}

					{#if enabled.has('html')}
						<div class="toolbar-divider"></div>
						<div class="toolbar-group">
							<HtmlButton {editor} />
						</div>
					{/if}
				{:else if !loadFailed}
					<!-- Holds the toolbar's height while the extensions load -->
					<div class="toolbar-loading"></div>
				{/if}
			</div>
		{/if}

		{#if loadFailed}
			<p class="load-error">The editor couldn't load. Reload the page to try again.</p>
		{/if}

		{#if enabled.has('link')}
			<div
				bind:this={linkBubbleMenuElement}
				class="link-bubble-menu"
				style="visibility: hidden; opacity: 0; position: absolute;"
			>
				{#if editorState.editor}
					<LinkActionMenu editor={editorState.editor} {editable} />
				{/if}
			</div>
		{/if}

		<div class="editor-content" bind:this={element}></div>
		<MentionMenu menu={mentionMenu} />
	</div>
</FormGroup>

<style>
	.editor-container {
		position: relative;
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius-lg);
		background: var(--paper-body-bg);
		font-family: var(--ui-font-family);
		transition: border-color 0.2s ease;
	}

	.editor-container.dragging {
		border-color: var(--ui-tertiary);
		border-style: dashed;
	}

	.toolbar {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.375rem;
		border-bottom: 1px solid var(--border-color);
		background: var(--paper-title-bg);
		border-radius: calc(var(--ui-radius-lg) - 1px) calc(var(--ui-radius-lg) - 1px) 0 0;
		flex-wrap: wrap;
	}

	.toolbar-group {
		display: flex;
		align-items: center;
		gap: 2px;
	}

	.toolbar-divider {
		width: 1px;
		height: 1.5rem;
		background: var(--border-color);
		margin: 0 0.25rem;
	}

	/* A group's divider has nothing to separate when earlier groups are switched off */
	.toolbar-divider:first-child {
		display: none;
	}

	.toolbar-loading {
		height: 1.75rem;
	}

	.load-error {
		margin: 0;
		padding: 1rem 1rem 0;
		color: var(--text-color);
	}

	.link-bubble-menu {
		z-index: 1100;
	}

	.editor-content {
		padding: 1rem;
		min-height: 12.5rem;
		color: var(--text-color);
	}

	/* TipTap Editor Styles */
	.editor-content :global(.ProseMirror) {
		outline: none;
	}

	.editor-content :global(.ProseMirror p) {
		margin: 0 0 1em 0;
	}

	.editor-content :global(.ProseMirror h1) {
		font-size: 2em;
		font-weight: bold;
		margin: 0.67em 0;
	}

	.editor-content :global(.ProseMirror h2) {
		font-size: 1.5em;
		font-weight: bold;
		margin: 0.75em 0;
	}

	.editor-content :global(.ProseMirror h3) {
		font-size: 1.17em;
		font-weight: bold;
		margin: 0.83em 0;
	}

	.editor-content :global(.ProseMirror ul),
	.editor-content :global(.ProseMirror ol) {
		padding-left: 1.5em;
		margin: 1em 0;
	}

	.editor-content :global(.ProseMirror code) {
		background: var(--page-bg);
		padding: 2px 0.375rem;
		border-radius: 0.1875rem;
		font-family: 'Monaco', 'Courier New', monospace;
		font-size: 0.9em;
		color: var(--ui-accent-text-color);
	}

	:global(.dark) .editor-content :global(.ProseMirror code) {
		color: var(--ui-accent);
	}

	.editor-content :global(.ProseMirror a) {
		color: var(--ui-link-color);
		text-decoration: underline;
		cursor: pointer;
		pointer-events: auto;
	}

	:global(.dark) .editor-content :global(.ProseMirror a) {
		color: var(--ui-tertiary);
	}

	.editor-content :global(.ProseMirror a.editor-link) {
		cursor: pointer;
		pointer-events: auto;
	}

	.editor-content :global(.ProseMirror a.editor-link:hover) {
		background: rgba(var(--ui-primary-rgbc), 0.1);
	}

	:global(.dark) .editor-content :global(.ProseMirror a.editor-link:hover) {
		background: rgba(var(--ui-accent-rgbc), 0.1);
	}

	/* Buttons keep the app.css button look instead of the link colours above. */
	.editor-content :global(.ProseMirror a.editor-link.editor-button) {
		color: var(--editor-button-fg);
		background-color: var(--editor-button-bg);
		text-decoration: none;
	}

	.editor-content :global(.ProseMirror a.editor-link.editor-button:hover),
	:global(.dark) .editor-content :global(.ProseMirror a.editor-link.editor-button:hover) {
		color: var(--editor-button-hover-fg);
		background-color: var(--editor-button-hover-bg);
	}

	/* Ensure the editor remains clickable while links show the action menu. */
	.editor-content :global(.ProseMirror) {
		pointer-events: auto;
	}

	.editor-content :global(.ProseMirror img) {
		max-width: 100%;
		height: auto;
	}

	/* Table styles */
	.editor-content :global(.ProseMirror .tableWrapper) {
		overflow-x: auto;
		margin: 1em 0;
	}

	.editor-content :global(.ProseMirror table) {
		border-collapse: collapse;
		table-layout: fixed;
		width: 100%;
		overflow: hidden;
	}

	.editor-content :global(.ProseMirror th),
	.editor-content :global(.ProseMirror td) {
		position: relative;
		border: 1px solid var(--border-color);
		padding: 0.375rem 0.625rem;
		vertical-align: top;
		min-width: 1em;
		box-sizing: border-box;
	}

	.editor-content :global(.ProseMirror th) {
		background: var(--paper-title-bg);
		font-weight: 600;
		text-align: left;
	}

	.editor-content :global(.ProseMirror table p) {
		margin: 0;
	}

	.editor-content :global(.ProseMirror .selectedCell::after) {
		content: '';
		position: absolute;
		inset: 0;
		background: rgba(var(--ui-primary-rgbc), 0.08);
		pointer-events: none;
		z-index: 2;
	}

	:global(.dark) .editor-content :global(.ProseMirror .selectedCell::after) {
		background: rgba(var(--ui-accent-rgbc), 0.12);
	}

	.editor-content :global(.ProseMirror .column-resize-handle) {
		position: absolute;
		top: 0;
		bottom: -2px;
		right: -2px;
		width: 0.25rem;
		background: var(--ui-tertiary);
		pointer-events: none;
		z-index: 20;
	}

	.editor-content :global(.ProseMirror.resize-cursor) {
		cursor: col-resize;
	}

	.editor-content :global(.ProseMirror [style*='text-align: left']) {
		text-align: left;
	}

	.editor-content :global(.ProseMirror [style*='text-align: center']) {
		text-align: center;
	}

	.editor-content :global(.ProseMirror [style*='text-align: right']) {
		text-align: right;
	}

	.editor-content :global(.ProseMirror [style*='text-align: justify']) {
		text-align: justify;
	}

	/* Placeholder styles */
	.editor-content :global(.ProseMirror p.is-editor-empty:first-child::before) {
		content: attr(data-placeholder);
		float: left;
		color: var(--placeholder-color);
		pointer-events: none;
		height: 0;
	}

	/* Alert styles */
	.editor-content :global(.ProseMirror .alert) {
		display: flex;
		flex-direction: column;
		border-radius: var(--ui-radius);
		padding: 0.5rem;
		margin: 0.5rem 0;
	}

	.editor-content :global(.ProseMirror .alert-title) {
		margin-bottom: 0.25rem;
		font-weight: 700;
	}

	.editor-content :global(.ProseMirror .alert-title::before) {
		content: attr(data-title-element);
		display: none;
	}

	.editor-content :global(.ProseMirror .alert-content) {
		line-height: 1.5;
	}

	/* Default variant - accent tint */
	.editor-content :global(.ProseMirror .alert-default) {
		background: rgba(var(--ui-accent-rgbc), 0.3);
		border: 1px solid var(--ui-accent);
		color: var(--text-color);
	}

	.editor-content :global(.ProseMirror .alert-default .alert-title) {
		color: var(--ui-primary-text-color);
	}

	/* Danger variant */
	.editor-content :global(.ProseMirror .alert-danger) {
		background: #f8d7da;
		color: #58151c;
		border: 1px solid #f1aeb5;
	}

	.editor-content :global(.ProseMirror .alert-danger .alert-title) {
		color: #58151c;
	}

	/* Warning variant */
	.editor-content :global(.ProseMirror .alert-warning) {
		background: #fff3cd;
		color: #664d03;
		border: 1px solid #ffe69c;
	}

	.editor-content :global(.ProseMirror .alert-warning .alert-title) {
		color: #664d03;
	}

	/* Dark mode alert variants */
	:global(.dark) .editor-content :global(.ProseMirror .alert-default) {
		background: rgba(var(--ui-primary-rgbc), 0.3);
		border-color: var(--ui-primary);
	}

	:global(.dark) .editor-content :global(.ProseMirror .alert-default .alert-title) {
		color: var(--white);
	}

	:global(.dark) .editor-content :global(.ProseMirror .alert-danger) {
		background: #2c0b0e;
		color: #ea868f;
		border-color: #842029;
	}

	:global(.dark) .editor-content :global(.ProseMirror .alert-danger .alert-title) {
		color: #ea868f;
	}

	:global(.dark) .editor-content :global(.ProseMirror .alert-warning) {
		background: #332701;
		color: #fff3cd;
		border-color: #997404;
	}

	:global(.dark) .editor-content :global(.ProseMirror .alert-warning .alert-title) {
		color: #fff3cd;
	}

	.editor-content :global(.alert p:last-child) {
		margin-bottom: 0;
	}

	.editor-content :global(.tiptap p:last-child) {
		margin-bottom: 0;
	}

	.editor-content :global(.alert) {
		margin-bottom: 1rem !important;
	}

	/* Collaboration caret styles */
	.editor-content :global(.collaboration-carets__caret) {
		position: relative;
		display: inline;
		border-left: 2px solid;
		margin-left: -1px;
		margin-right: -1px;
		pointer-events: none;
		word-break: normal;
	}

	.editor-content :global(.collaboration-carets__label) {
		position: absolute;
		top: -1.4em;
		left: -1px;
		font-size: 0.75rem;
		font-weight: 600;
		line-height: normal;
		padding: 0.1rem 0.3rem;
		border-radius: 0.1875rem 0.1875rem 0.1875rem 0;
		color: #fff;
		white-space: nowrap;
		user-select: none;
		pointer-events: none;
	}

	/* Collaboration selection highlight */
	.editor-content :global(.ProseMirror-yjs-selection) {
		display: inline;
	}
</style>
