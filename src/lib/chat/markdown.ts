// The markdown subset the assistant answers in, parsed into a tree that ChatMarkdown renders with Svelte elements: no
// HTML string is ever built, so nothing in an answer can become markup. The forms: fenced code, inline code, links with
// an allowed address, headings, bold, italic, strike-through, block quotes, ordered and unordered lists and line breaks.

import { isLinkableUrl } from './links.js';

export type ChatInlineNode =
	| { type: 'text'; text: string }
	| { type: 'code'; text: string }
	| { type: 'strong' | 'em' | 'del'; children: ChatInlineNode[] }
	| { type: 'link'; href: string; children: ChatInlineNode[] };

export type ChatBlockNode =
	| { type: 'paragraph'; lines: ChatInlineNode[][] }
	| { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: ChatInlineNode[] }
	| { type: 'quote'; lines: ChatInlineNode[][] }
	| { type: 'list'; ordered: boolean; items: ChatInlineNode[][] }
	| { type: 'code'; language: string; text: string };

const FENCE = '```';
const HEADING = /^(#{1,6})\s+(.+)$/;
const QUOTE = /^>\s+(.+)$/;
const ORDERED_ITEM = /^\d+\.\s+(.+)$/;
const UNORDERED_ITEM = /^[-*]\s+(.+)$/;
const LANGUAGE = /^\w*/;

/** The blocks of an answer. A fence that is not closed yet (the answer is still streaming) runs to the end. */
export function parseChatMarkdown(source: string): ChatBlockNode[] {
	const blocks: ChatBlockNode[] = [];
	let rest = source.replaceAll('\r\n', '\n');

	while (rest !== '') {
		const open = rest.indexOf(FENCE);
		if (open < 0) {
			parseLines(rest, blocks);
			break;
		}

		parseLines(rest.slice(0, open), blocks);
		const body = rest.slice(open + FENCE.length);
		const close = body.indexOf(FENCE);
		const inner = close < 0 ? body : body.slice(0, close);
		const language = LANGUAGE.exec(inner)?.[0] ?? '';
		let code = inner.slice(language.length);
		if (code.startsWith('\n')) code = code.slice(1);
		blocks.push({ type: 'code', language: language || 'plaintext', text: code.trim() });
		rest = close < 0 ? '' : body.slice(close + FENCE.length);
	}

	return blocks;
}

function parseLines(text: string, blocks: ChatBlockNode[]): void {
	let paragraph: ChatInlineNode[][] | null = null;
	let quote: ChatInlineNode[][] | null = null;
	let list: { ordered: boolean; items: ChatInlineNode[][] } | null = null;

	const flush = (): void => {
		if (paragraph) blocks.push({ type: 'paragraph', lines: paragraph });
		if (quote) blocks.push({ type: 'quote', lines: quote });
		if (list) blocks.push({ type: 'list', ordered: list.ordered, items: list.items });
		paragraph = quote = list = null;
	};

	for (const line of text.split('\n')) {
		const heading = HEADING.exec(line);
		const quoted = heading ? null : QUOTE.exec(line);
		const ordered = heading || quoted ? null : ORDERED_ITEM.exec(line);
		const unordered = heading || quoted || ordered ? null : UNORDERED_ITEM.exec(line);

		if (heading) {
			flush();
			blocks.push({
				type: 'heading',
				level: heading[1].length as 1 | 2 | 3 | 4 | 5 | 6,
				children: parseChatInline(heading[2])
			});
		} else if (quoted) {
			if (!quote) flush();
			quote ??= [];
			quote.push(parseChatInline(quoted[1]));
		} else if (ordered || unordered) {
			const isOrdered = ordered !== null;
			const item = (ordered ?? unordered)![1];
			if (!list || list.ordered !== isOrdered) {
				flush();
				list = { ordered: isOrdered, items: [] };
			}
			list.items.push(parseChatInline(item));
		} else if (line.trim() === '') {
			flush();
		} else {
			if (!paragraph) flush();
			paragraph ??= [];
			paragraph.push(parseChatInline(line));
		}
	}
	flush();
}

const LINK = /\[([^\]]+)\]\(([^)]+)\)/;

interface EmphasisRule {
	type: 'strong' | 'em' | 'del';
	pattern: RegExp;
}

// A bold delimiter wins over an italic one that starts at the same place.
const EMPHASIS: EmphasisRule[] = [
	{ type: 'strong', pattern: /\*\*([^*]+)\*\*/ },
	{ type: 'strong', pattern: /__([^_]+)__/ },
	{ type: 'em', pattern: /(?<!\w)\*([^*]+)\*(?!\w)/ },
	{ type: 'em', pattern: /(?<!\w)_([^_]+)_(?!\w)/ },
	{ type: 'del', pattern: /~~([^~]+)~~/ }
];

/** The inline nodes of one line: code spans first, then links, then emphasis inside what remains. */
export function parseChatInline(text: string): ChatInlineNode[] {
	const nodes: ChatInlineNode[] = [];
	let rest = text;
	for (;;) {
		const open = rest.indexOf('`');
		const close = open < 0 ? -1 : rest.indexOf('`', open + 1);
		if (close < 0 || close === open + 1) {
			append(nodes, parseLinks(rest));
			break;
		}
		append(nodes, parseLinks(rest.slice(0, open)));
		nodes.push({ type: 'code', text: rest.slice(open + 1, close) });
		rest = rest.slice(close + 1);
	}
	return nodes;
}

function parseLinks(text: string): ChatInlineNode[] {
	const nodes: ChatInlineNode[] = [];
	let rest = text;
	let match = LINK.exec(rest);
	while (match) {
		const [whole, label, url] = match;
		if (isLinkableUrl(url)) {
			append(nodes, parseEmphasis(rest.slice(0, match.index)));
			nodes.push({ type: 'link', href: url, children: parseEmphasis(label) });
		} else {
			// An address of another form (javascript:, data:, ...) stays text.
			append(nodes, parseEmphasis(rest.slice(0, match.index + whole.length)));
		}
		rest = rest.slice(match.index + whole.length);
		match = LINK.exec(rest);
	}
	append(nodes, parseEmphasis(rest));
	return nodes;
}

/** Appends nodes, joining a text node to a text node before it. */
function append(nodes: ChatInlineNode[], more: ChatInlineNode[]): void {
	for (const node of more) {
		if (node.type === 'text') pushText(nodes, node.text);
		else nodes.push(node);
	}
}

function parseEmphasis(text: string): ChatInlineNode[] {
	const nodes: ChatInlineNode[] = [];
	let rest = text;
	while (rest !== '') {
		let best: { rule: EmphasisRule; match: RegExpExecArray } | null = null;
		for (const rule of EMPHASIS) {
			const match = rule.pattern.exec(rest);
			if (match && (best === null || match.index < best.match.index)) best = { rule, match };
		}
		if (best === null) {
			pushText(nodes, rest);
			break;
		}
		pushText(nodes, rest.slice(0, best.match.index));
		nodes.push({ type: best.rule.type, children: parseEmphasis(best.match[1]) });
		rest = rest.slice(best.match.index + best.match[0].length);
	}
	return nodes;
}

function pushText(nodes: ChatInlineNode[], text: string): void {
	if (text === '') return;
	const last = nodes.at(-1);
	if (last?.type === 'text') last.text += text;
	else nodes.push({ type: 'text', text });
}
