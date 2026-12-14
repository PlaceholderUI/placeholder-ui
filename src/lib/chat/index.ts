// The chat widget, and the pieces a host can build its own chat UI from: the controller, the API client, the
// event-stream decoder and the markdown parser.
export { default as ChatWidget } from './ChatWidget.svelte';
export type { ChatWidgetProps } from './ChatWidget.svelte';
export { default as ChatMessages } from './ChatMessages.svelte';
export type { ChatMessagesProps } from './ChatMessages.svelte';
export { default as ChatMarkdown } from './ChatMarkdown.svelte';
export type { ChatMarkdownProps } from './ChatMarkdown.svelte';
export { default as ChatFeedbackForm } from './ChatFeedbackForm.svelte';
export type { ChatFeedbackFormProps } from './ChatFeedbackForm.svelte';
export { ChatController } from './chatController.svelte.js';
export type { ChatControllerHost } from './chatController.svelte.js';
export { ChatApi, ChatApiError, chatApiUrl } from './chatApi.js';
export type { ChatApiConfig } from './chatApi.js';
export { EventStreamDecoder, parseStreamPayload, CHAT_DONE_PAYLOAD } from './stream.js';
export { parseChatMarkdown, parseChatInline } from './markdown.js';
export type { ChatBlockNode, ChatInlineNode } from './markdown.js';
export { isLinkableUrl, isPlainClick, promotionHref } from './links.js';
export { defaultChatLabels, defaultFeedbackReasons, CHAT_FEEDBACK_MAX_LENGTH } from './defaults.js';
export { appRootPortal } from './portal.js';
export type * from './types.js';
