// The wire contract of the chat API: the response bodies (camelCase), the request bodies and the events of
// POST {apiPath}/messages. Widgets already deployed use the same API, so these shapes are fixed. Only the members the
// widget reads are declared; the server sends more.

/** One element of GET {apiPath}/sessions. */
export interface ChatSessionSummary {
	id: number;
	title: string | null;
	lastMessageDate: string;
	isActive: boolean;
}

/** One question-and-answer row of a stored session. A question still unanswered has assistantResponse null. */
export interface ChatStoredMessage {
	id: number;
	userMessage: string | null;
	assistantResponse: string | null;
	timestamp: string;
}

/** GET {apiPath}/sessions/{id}. */
export interface ChatSessionDetail extends ChatSessionSummary {
	wasHelpful: boolean | null;
	messages: ChatStoredMessage[] | null;
}

/** POST {apiPath}/sessions. */
export interface ChatSessionCreated {
	id: number;
	title: string | null;
}

/** A suggested resource of the event stream. The server writes these members in PascalCase. */
export interface ChatPromotion {
	Title: string | null;
	Url: string | null;
	BriefDescription: string | null;
}

/** One event of the answer stream, in the order the server sends them. */
export type ChatStreamEvent =
	| { kind: 'promotions'; promotions: ChatPromotion[] }
	| { kind: 'token'; token: string }
	| { kind: 'error'; error: string }
	| { kind: 'title'; title: string }
	| { kind: 'done' };

/** What the host tells the chat about the page it is shown on. */
export interface ChatPageContext {
	/** The content item the reader is viewing, sent with every question so the answer can use it; null for none. */
	articleId: string | null;
	/** The space (or other grouping) of that item, recorded with a new session; null for none. */
	spaceId: number | null;
	/** The address recorded with a new session. */
	pageUrl: string;
}

/** The reader's verdict, as the widget collects it (the API body adds the rating). */
export interface ChatFeedback {
	wasHelpful: boolean;
	feedback: string;
	reasons: string[];
}

/** One reason a reader can give for an unhelpful answer: the code the server stores and the text shown. */
export interface ChatFeedbackReason {
	code: string;
	label: string;
}

/** One exchange shown in the window: the question, the answer so far and its suggested resources. */
export interface ChatExchange {
	/** A key for the list, unique within one widget. */
	key: number;
	userMessage: string;
	assistantResponse: string;
	promotions: ChatPromotion[];
	timestamp: Date;
	/** True while this exchange's answer streams. */
	streaming: boolean;
}

/** Every text the widget shows. A host passes the ones it wants to change. */
export interface ChatLabels {
	openChat: string;
	newChat: string;
	history: string;
	fullscreen: string;
	exitFullscreen: string;
	close: string;
	emptyTitle: string;
	emptyText: string;
	noSessions: string;
	sessionsLabel: string;
	messagesLabel: string;
	inputLabel: string;
	inputPlaceholder: string;
	send: string;
	typing: string;
	excludedTitle: string;
	excludedText: string;
	promotions: string;
	helpful: string;
	notHelpful: string;
	reasonsTitle: string;
	feedbackLabel: string;
	feedbackPlaceholder: string;
	feedbackSubmit: string;
	feedbackThanks: string;
	sendError: string;
}
