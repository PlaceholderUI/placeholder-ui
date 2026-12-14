import type { ChatPromotion, ChatStreamEvent } from './types.js';

/** The payload the server sends after the last token. */
export const CHAT_DONE_PAYLOAD = '[DONE]';

/**
 * A decoder of the server-sent event stream of POST {apiPath}/messages: every event is one line "data: <payload>"
 * followed by a blank line. Text arrives in chunks that may end inside a line, so the unfinished line is kept until the
 * rest arrives.
 */
export class EventStreamDecoder {
	#buffer = '';

	/** Adds a chunk and returns the payloads of every line it completed. */
	push(chunk: string): string[] {
		this.#buffer += chunk;
		const payloads: string[] = [];
		let end = this.#buffer.indexOf('\n');
		while (end >= 0) {
			const line = this.#buffer.slice(0, end);
			this.#buffer = this.#buffer.slice(end + 1);
			const payload = dataOf(line);
			if (payload !== null) payloads.push(payload);
			end = this.#buffer.indexOf('\n');
		}
		return payloads;
	}

	/** The payload of a last line the stream did not end with a line feed. */
	finish(): string[] {
		const payload = dataOf(this.#buffer);
		this.#buffer = '';
		return payload === null ? [] : [payload];
	}
}

function dataOf(line: string): string | null {
	const text = line.endsWith('\r') ? line.slice(0, -1) : line;
	return text.startsWith('data: ') ? text.slice(6) : null;
}

/**
 * The events of one payload. A payload is "[DONE]" or a JSON object with one of token, title, error or promotions; a
 * payload that is not JSON is ignored. An empty token, title or error, and an empty resource list, carry nothing and
 * are left out.
 */
export function parseStreamPayload(payload: string): ChatStreamEvent[] {
	if (payload === CHAT_DONE_PAYLOAD) return [{ kind: 'done' }];

	let parsed: unknown;
	try {
		parsed = JSON.parse(payload);
	} catch {
		return [];
	}
	if (typeof parsed !== 'object' || parsed === null) return [];

	const value = parsed as Record<string, unknown>;
	const events: ChatStreamEvent[] = [];
	if (Array.isArray(value.promotions) && value.promotions.length > 0)
		events.push({ kind: 'promotions', promotions: value.promotions.map(toPromotion) });
	if (typeof value.token === 'string' && value.token !== '')
		events.push({ kind: 'token', token: value.token });
	if (typeof value.error === 'string' && value.error !== '')
		events.push({ kind: 'error', error: value.error });
	if (typeof value.title === 'string' && value.title !== '')
		events.push({ kind: 'title', title: value.title });
	return events;
}

function toPromotion(value: unknown): ChatPromotion {
	const item = (typeof value === 'object' && value !== null ? value : {}) as Record<
		string,
		unknown
	>;
	return {
		Title: typeof item.Title === 'string' ? item.Title : null,
		Url: typeof item.Url === 'string' ? item.Url : null,
		BriefDescription: typeof item.BriefDescription === 'string' ? item.BriefDescription : null
	};
}
