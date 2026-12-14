import { ChatApi, type ChatApiConfig } from './chatApi.js';
import type {
	ChatExchange,
	ChatFeedback,
	ChatPageContext,
	ChatSessionSummary,
	ChatStoredMessage
} from './types.js';

/** What the controller reads from its host at call time. */
export interface ChatControllerHost {
	api: () => ChatApiConfig;
	context: () => ChatPageContext;
	/** The answer shown when a question could not be sent or its stream broke off. */
	sendErrorText: () => string;
}

/**
 * The state and actions of one chat widget. One conversation is shown at a time; closing the window forgets it (it
 * stays stored on the server and can be reopened from the history). destroy() aborts every request still open, so a
 * widget removed while an answer streams ends that request as leaving a page does.
 */
export class ChatController {
	open = $state(false);
	fullscreen = $state(false);
	showingSessions = $state(false);
	streaming = $state(false);
	sessionId = $state<number | null>(null);
	/** null until the history was loaded once. */
	sessions = $state<ChatSessionSummary[] | null>(null);
	exchanges = $state<ChatExchange[]>([]);
	feedbackSent = $state(false);

	readonly #host: ChatControllerHost;
	readonly #requests = new AbortController();
	readonly #api: ChatApi;
	#destroyed = false;
	#nextKey = 1;

	constructor(host: ChatControllerHost) {
		this.#host = host;
		this.#api = new ChatApi(host.api, this.#requests.signal);
	}

	get destroyed(): boolean {
		return this.#destroyed;
	}

	toggle(): void {
		if (this.open) this.close();
		else this.open = true;
	}

	/** Closes the window and forgets the conversation shown. */
	close(): void {
		this.open = false;
		this.fullscreen = false;
		this.showingSessions = false;
		this.sessionId = null;
		this.exchanges = [];
		this.feedbackSent = false;
	}

	toggleFullscreen(): void {
		this.fullscreen = !this.fullscreen;
	}

	/** Shows or hides the history; showing it reloads it. */
	toggleSessions(): void {
		this.showingSessions = !this.showingSessions;
		if (this.showingSessions) void this.loadSessions();
	}

	async loadSessions(): Promise<void> {
		try {
			const sessions = await this.#api.listSessions();
			if (!this.#destroyed) this.sessions = sessions;
		} catch (error) {
			this.#report('Error loading chat sessions', error);
		}
	}

	/** Starts an empty conversation recorded with the page the reader is on. True when the session was created. */
	async startNewChat(): Promise<boolean> {
		try {
			const session = await this.#api.createSession(this.#host.context());
			if (this.#destroyed) return false;
			this.sessionId = session.id;
			this.exchanges = [];
			this.feedbackSent = false;
			if (this.showingSessions || this.sessions !== null) void this.loadSessions();
			return true;
		} catch (error) {
			this.#report('Error creating chat session', error);
			return false;
		}
	}

	/** Shows a stored conversation and hides the history. */
	async loadSession(sessionId: number): Promise<void> {
		try {
			const session = await this.#api.getSession(sessionId);
			if (this.#destroyed) return;
			this.sessionId = session.id;
			this.exchanges = (session.messages ?? []).map((message) => this.#fromStored(message));
			this.feedbackSent = session.wasHelpful !== null && session.wasHelpful !== undefined;
			this.showingSessions = false;
		} catch (error) {
			this.#report('Error loading chat session', error);
		}
	}

	/**
	 * Asks a question in the conversation shown, starting one when there is none, and streams the answer into it. A
	 * blank question, or one asked while an answer streams, is ignored. False when nothing was sent.
	 */
	async send(text: string): Promise<boolean> {
		const question = text.trim();
		if (question === '' || this.streaming) return false;

		this.streaming = true;
		try {
			if (this.sessionId === null && !(await this.startNewChat())) return false;
			const sessionId = this.sessionId;
			if (sessionId === null || this.#destroyed) return false;

			this.exchanges.push({
				key: this.#nextKey++,
				userMessage: question,
				assistantResponse: '',
				promotions: [],
				timestamp: new Date(),
				streaming: true
			});
			// The proxy the array holds, so that every change below is seen by the view.
			const exchange = this.exchanges[this.exchanges.length - 1];

			try {
				await this.#api.sendMessage(
					sessionId,
					question,
					this.#host.context().articleId,
					(event) => {
						if (this.#destroyed) return;
						switch (event.kind) {
							case 'token':
								exchange.assistantResponse += event.token;
								break;
							case 'error':
								exchange.assistantResponse = event.error;
								break;
							case 'promotions':
								exchange.promotions = event.promotions;
								break;
							case 'title':
								this.#renameSession(sessionId, event.title);
								break;
						}
					}
				);
			} catch (error) {
				if (this.#destroyed) return false;
				this.#report('Error sending chat message', error);
				exchange.assistantResponse = this.#host.sendErrorText();
			} finally {
				exchange.streaming = false;
			}
			return true;
		} finally {
			this.streaming = false;
		}
	}

	/** Records the reader's verdict on the conversation shown. True when the server accepted it. */
	async submitFeedback(feedback: ChatFeedback): Promise<boolean> {
		const sessionId = this.sessionId;
		if (sessionId === null || this.feedbackSent) return false;
		try {
			await this.#api.submitFeedback(sessionId, feedback);
			if (this.#destroyed || this.sessionId !== sessionId) return false;
			this.feedbackSent = true;
			return true;
		} catch (error) {
			this.#report('Error submitting chat feedback', error);
			return false;
		}
	}

	/** Ends every request still open; the controller changes no state afterwards. */
	destroy(): void {
		this.#destroyed = true;
		this.#requests.abort();
	}

	#renameSession(sessionId: number, title: string): void {
		const session = this.sessions?.find((item) => item.id === sessionId);
		if (session) session.title = title;
		if (this.sessions !== null) void this.loadSessions();
	}

	#fromStored(message: ChatStoredMessage): ChatExchange {
		return {
			key: this.#nextKey++,
			userMessage: message.userMessage ?? '',
			assistantResponse: message.assistantResponse ?? '',
			promotions: [],
			timestamp: new Date(message.timestamp),
			streaming: false
		};
	}

	// A request a destroyed widget had open was aborted on purpose and is not an error.
	#report(context: string, error: unknown): void {
		if (this.#destroyed) return;
		console.error(`${context}:`, error);
	}
}
