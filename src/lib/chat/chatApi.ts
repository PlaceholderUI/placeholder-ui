import { EventStreamDecoder, parseStreamPayload } from './stream.js';
import type {
	ChatFeedback,
	ChatPageContext,
	ChatSessionCreated,
	ChatSessionDetail,
	ChatSessionSummary,
	ChatStreamEvent
} from './types.js';

/** Where and how the widget calls the chat API. Read before every request, so a host may change it at any time. */
export interface ChatApiConfig {
	/** The origin (and base path) of the API, e.g. https://api.example; a trailing slash is ignored. Empty = this origin. */
	baseUrl: string;
	/** The path of the chat endpoints under baseUrl. */
	apiPath: string;
	/** The access token sent as "Authorization: Bearer <token>"; nothing is sent when it gives no token. */
	getAuthToken?: () => Promise<string | null | undefined> | string | null | undefined;
	/** The fetch to call instead of the global one, e.g. a mock server in a demo or a test. */
	fetch?: typeof fetch;
}

/** A request the server answered with a status other than 2xx. */
export class ChatApiError extends Error {
	readonly status: number;

	constructor(status: number) {
		super(`The chat API answered ${status}.`);
		this.name = 'ChatApiError';
		this.status = status;
	}
}

/** The address of one endpoint: the base without trailing slashes, the path with one leading slash. */
export function chatApiUrl(config: ChatApiConfig, path: string): string {
	let base = config.baseUrl;
	while (base.endsWith('/')) base = base.slice(0, -1);
	let apiPath = config.apiPath.trim();
	while (apiPath.endsWith('/')) apiPath = apiPath.slice(0, -1);
	if (apiPath !== '' && !apiPath.startsWith('/')) apiPath = '/' + apiPath;
	return base + apiPath + path;
}

/**
 * The five calls of the widget. Every request carries the signal given here, so aborting it ends every request still
 * open, a streamed answer included: the server then stores the part streamed so far and generates no title.
 */
export class ChatApi {
	readonly #config: () => ChatApiConfig;
	readonly #signal: AbortSignal;

	constructor(config: () => ChatApiConfig, signal: AbortSignal) {
		this.#config = config;
		this.#signal = signal;
	}

	/** The reader's sessions that hold a question, most recently active first. */
	async listSessions(): Promise<ChatSessionSummary[]> {
		const response = await this.#fetch('/sessions');
		return (await response.json()) as ChatSessionSummary[];
	}

	/** A new session recorded with the page it was started on. */
	async createSession(context: ChatPageContext): Promise<ChatSessionCreated> {
		const response = await this.#fetch('/sessions', {
			method: 'POST',
			body: JSON.stringify({
				articleId: context.articleId,
				spaceId: context.spaceId,
				pageUrl: context.pageUrl
			})
		});
		return (await response.json()) as ChatSessionCreated;
	}

	/** One of the reader's sessions with every message. */
	async getSession(sessionId: number): Promise<ChatSessionDetail> {
		const response = await this.#fetch(`/sessions/${encodeURIComponent(String(sessionId))}`);
		return (await response.json()) as ChatSessionDetail;
	}

	/**
	 * Asks a question and hands every event of the streamed answer to onEvent as it arrives. Resolves when the stream
	 * ends; rejects with ChatApiError when the server refused the question (404 for a session that is not the reader's,
	 * 400 for an empty message) and with the fetch error when the connection fails or the signal aborts it.
	 */
	async sendMessage(
		sessionId: number,
		message: string,
		articleId: string | null,
		onEvent: (event: ChatStreamEvent) => void
	): Promise<void> {
		const response = await this.#fetch('/messages', {
			method: 'POST',
			body: JSON.stringify({ sessionId, message, articleId })
		});
		if (response.body === null) return;

		const reader = response.body.getReader();
		const decoder = new TextDecoder();
		const events = new EventStreamDecoder();
		const emit = (payloads: string[]): void => {
			for (const payload of payloads)
				for (const event of parseStreamPayload(payload)) onEvent(event);
		};

		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			emit(events.push(decoder.decode(value, { stream: true })));
		}
		emit(events.push(decoder.decode()));
		emit(events.finish());
	}

	/** Records the reader's verdict on the session's answers. */
	async submitFeedback(sessionId: number, feedback: ChatFeedback): Promise<void> {
		await this.#fetch(`/sessions/${encodeURIComponent(String(sessionId))}/feedback`, {
			method: 'POST',
			body: JSON.stringify({
				// The server expects a rating with each verdict: 5 for helpful, 1 for not helpful.
				rating: feedback.wasHelpful ? 5 : 1,
				feedback: feedback.feedback,
				wasHelpful: feedback.wasHelpful,
				reasons: feedback.reasons
			})
		});
	}

	async #fetch(path: string, init: RequestInit = {}): Promise<Response> {
		const config = this.#config();
		const headers = new Headers(init.headers);
		if (init.body !== undefined) headers.set('Content-Type', 'application/json');
		const token = config.getAuthToken ? await config.getAuthToken() : null;
		if (token) headers.set('Authorization', `Bearer ${token}`);

		const request = config.fetch ?? fetch;
		const response = await request(chatApiUrl(config, path), {
			...init,
			headers,
			signal: this.#signal
		});
		if (!response.ok) throw new ChatApiError(response.status);
		return response;
	}
}
