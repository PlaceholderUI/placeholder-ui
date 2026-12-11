import type { Editor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { SuggestionOptions, SuggestionProps } from '@tiptap/suggestion';
import type { MentionNodeAttrs } from '@tiptap/extension-mention';

/** Something that can be mentioned: a person, a team, a tag... */
export interface MentionItem {
	/** Your identifier for it, saved in the HTML as `data-id` */
	id: string;
	/** Shown in the editor after the trigger character, saved as `data-label` */
	label: string;
	/** Secondary text in the suggestion list only (an email or role, say) */
	description?: string;
}

/** One trigger character and where its suggestions come from */
export interface MentionTrigger {
	/** The character that opens the suggestion list (default `@`) */
	char?: string;
	/** Returns the matches for the text typed after the trigger, which is `''` straight after
	 * the trigger itself. `signal` aborts once the query has moved on, so a fetch can pass it
	 * along. Limit the number of results yourself. */
	items: (query: string, signal: AbortSignal) => MentionItem[] | Promise<MentionItem[]>;
	/** Wait this long (ms) after typing stops before calling `items` (default 0). Around 150
	 * suits a server search. */
	debounce?: number;
	/** Let the query contain spaces, e.g. to search full names (default false) */
	allowSpaces?: boolean;
	/** Shown when nothing matches (default `No matches`) */
	emptyText?: string;
}

/** The `mentions` prop: one trigger, or several with different characters (`@` and `#`) */
export type MentionsConfig = MentionTrigger | readonly MentionTrigger[];

/** A mention in the document, as returned by the editors' `getMentions()` */
export interface MentionedItem {
	id: string;
	label: string | null;
	/** The trigger character it was inserted with */
	char: string;
}

/** Suggestion options handed to the Mention extension, one per trigger */
export type MentionSuggestion = Omit<SuggestionOptions<MentionItem, MentionNodeAttrs>, 'editor'>;

let nextId = 0;

/**
 * State of an editor's mention suggestion list. The suggestion plugin drives it through the
 * render hooks from `suggestions()`; `MentionMenu.svelte` displays it.
 */
export class MentionMenuState {
	/** id of the listbox; its options are `${id}-${index}` */
	readonly id = `pui-mention-${++nextId}`;
	/** A suggestion is in progress */
	open = $state(false);
	/** The editor has focus; the list hides (but stays active) while it doesn't */
	focused = $state(true);
	items = $state.raw<MentionItem[]>([]);
	loading = $state(false);
	/** Index of the highlighted item */
	active = $state(0);
	emptyText = $state('No matches');
	/** The decoration wrapping the typed trigger and query, which the list is placed against */
	anchor = $state.raw<HTMLElement | null>(null);

	readonly visible = $derived(this.open && this.focused && this.anchor !== null);

	#editor: Editor | null = null;
	#command: ((attrs: MentionNodeAttrs) => void) | null = null;
	#query = '';

	#onFocus = () => {
		this.focused = true;
		this.#syncAria();
	};
	#onBlur = () => {
		this.focused = false;
		this.#syncAria();
	};

	/** Suggestion options for the Mention extension, one per configured trigger */
	suggestions(config: MentionsConfig | undefined): MentionSuggestion[] {
		if (!config) return [];
		const triggers: readonly MentionTrigger[] = Array.isArray(config)
			? config
			: [config as MentionTrigger];

		return triggers.map((trigger) => ({
			char: trigger.char ?? '@',
			allowSpaces: trigger.allowSpaces ?? false,
			debounce: trigger.debounce ?? 0,
			decorationClass: 'editor-mention-query',
			items: ({ query, signal }) => trigger.items(query, signal),
			render: () => ({
				onStart: (props) => this.#start(props, trigger),
				onUpdate: (props) => this.#update(props),
				onExit: () => this.#exit(),
				onKeyDown: ({ event }) => this.#keyDown(event)
			})
		}));
	}

	/** Inserts the item at `index` in place of the typed trigger and query */
	select(index: number) {
		const item = this.items[index];
		if (item && this.#command) this.#command({ id: item.id, label: item.label });
	}

	/** Highlights the item at `index` (pointer hover) */
	highlight(index: number) {
		if (index === this.active) return;
		this.active = index;
		this.#syncAria();
	}

	#start(props: SuggestionProps<MentionItem, MentionNodeAttrs>, trigger: MentionTrigger) {
		this.#editor = props.editor;
		this.#editor.on('focus', this.#onFocus);
		this.#editor.on('blur', this.#onBlur);
		this.focused = props.editor.isFocused;
		this.emptyText = trigger.emptyText ?? 'No matches';
		this.#query = props.query;
		this.active = 0;
		this.open = true;
		this.#update(props);
	}

	#update(props: SuggestionProps<MentionItem, MentionNodeAttrs>) {
		if (props.query !== this.#query) {
			this.#query = props.query;
			this.active = 0;
		}
		this.items = props.items;
		this.loading = props.loading;
		this.#command = props.command;
		this.anchor = props.decorationNode instanceof HTMLElement ? props.decorationNode : null;
		if (this.active >= this.items.length) this.active = Math.max(0, this.items.length - 1);
		this.#syncAria();
	}

	#exit() {
		this.open = false;
		this.items = [];
		this.anchor = null;
		this.#command = null;
		this.#syncAria();
		this.#editor?.off('focus', this.#onFocus);
		this.#editor?.off('blur', this.#onBlur);
		this.#editor = null;
	}

	#keyDown(event: KeyboardEvent): boolean {
		const count = this.items.length;
		if (!count) return false;

		switch (event.key) {
			case 'ArrowDown':
				this.active = (this.active + 1) % count;
				break;
			case 'ArrowUp':
				this.active = (this.active - 1 + count) % count;
				break;
			case 'Enter':
			case 'Tab':
				this.select(this.active);
				break;
			default:
				return false;
		}
		this.#syncAria();
		return true;
	}

	/** Combobox attributes on the editable element, so screen readers follow the highlight.
	 * Set only while the listbox is rendered (open, focused and with items), so `aria-controls`
	 * and `aria-activedescendant` never point at a missing element; removed again on close. */
	#syncAria() {
		const dom = this.#editor?.view.dom;
		if (!dom) return;
		if (this.visible && this.items.length) {
			dom.setAttribute('aria-autocomplete', 'list');
			dom.setAttribute('aria-haspopup', 'listbox');
			dom.setAttribute('aria-expanded', 'true');
			dom.setAttribute('aria-controls', this.id);
			dom.setAttribute('aria-activedescendant', `${this.id}-${this.active}`);
		} else {
			dom.removeAttribute('aria-autocomplete');
			dom.removeAttribute('aria-haspopup');
			dom.removeAttribute('aria-expanded');
			dom.removeAttribute('aria-controls');
			dom.removeAttribute('aria-activedescendant');
		}
	}
}

/** The mentions in a document, in order, each listed once per trigger character */
export function collectMentions(doc: ProseMirrorNode): MentionedItem[] {
	const seen = new Set<string>();
	const result: MentionedItem[] = [];
	doc.descendants((node) => {
		if (node.type.name !== 'mention' || !node.attrs.id) return;
		const char: string = node.attrs.mentionSuggestionChar ?? '@';
		const key = `${char}\u0000${node.attrs.id}`;
		if (seen.has(key)) return;
		seen.add(key);
		result.push({ id: node.attrs.id, label: node.attrs.label ?? null, char });
	});
	return result;
}
