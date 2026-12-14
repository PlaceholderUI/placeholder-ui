import type { ChatFeedbackReason, ChatLabels } from './types.js';

/** The widget's texts. A host overrides any of them with the `labels` prop. */
export const defaultChatLabels: ChatLabels = {
	openChat: 'Open chat',
	newChat: 'New Chat',
	history: 'Chat History',
	fullscreen: 'Fullscreen',
	exitFullscreen: 'Exit Fullscreen',
	close: 'Close',
	emptyTitle: 'Start a Conversation',
	emptyText: 'Have a question or looking for information? Start a chat with the assistant.',
	noSessions: 'No previous chats',
	sessionsLabel: 'Previous chats',
	messagesLabel: 'Conversation',
	inputLabel: 'Message',
	inputPlaceholder: 'Type your message...',
	send: 'Send',
	typing: 'The assistant is answering',
	excludedTitle: 'This page is excluded from AI.',
	excludedText: "Its content won't be used to answer your questions.",
	promotions: 'Suggested resources:',
	helpful: 'Helpful',
	notHelpful: 'Not helpful',
	reasonsTitle: 'Help us improve this answer (select all that apply)',
	feedbackLabel: 'Tell us more',
	feedbackPlaceholder: 'Tell us more (optional)...',
	feedbackSubmit: 'Submit',
	feedbackThanks: 'Thanks for your feedback!',
	sendError: 'Sorry, I encountered an error. Please try again.'
};

/**
 * The reasons offered for an unhelpful answer. The server stores only the codes it knows, so a host whose server knows
 * other codes passes its own list with the `feedbackReasons` prop.
 */
export const defaultFeedbackReasons: readonly ChatFeedbackReason[] = [
	{ code: 'out-of-date', label: 'Out of date' },
	{ code: 'not-relevant', label: 'Not relevant' },
	{ code: 'could-not-find', label: "Couldn't find what I needed" },
	{ code: 'inaccurate', label: 'Inaccurate or misleading' }
];

/** The longest feedback remark the widget accepts. */
export const CHAT_FEEDBACK_MAX_LENGTH = 500;
