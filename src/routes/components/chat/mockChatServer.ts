// An in-memory chat API for the showcase: the five endpoints ChatApi calls, with answers streamed as server-sent
// events in small chunks (so events are cut across chunk boundaries, as on a real network).

export interface MockRequestLog {
	method: string;
	path: string;
	auth: string | null;
	body: string | null;
}

export interface MockChatOptions {
	/** Called for every request, to show what the widget sends. */
	onrequest?: (entry: MockRequestLog) => void;
	/** When true, POST /messages answers 500. */
	failMessages?: () => boolean;
}

interface Session {
	id: number;
	title: string;
	lastMessageDate: string;
	wasHelpful: boolean | null;
	messages: { id: number; userMessage: string; assistantResponse: string; timestamp: string }[];
}

const SAMPLE_ANSWER = `Here is what I found about **{topic}**.

### Key points
1. Components use \`$state\` and \`$derived\` runes.
2. Colours come from the \`--ui-*\` tokens, so the chat follows your theme.
3. Links only open for safe addresses: [the Buttons page](/components/buttons) works, while [this one](javascript:alert('hi')) stays plain text.

> Answers are parsed into a tree and rendered as elements, so markup like <script>alert(1)</script> shows as text.

\`\`\`ts
const chat = new ChatController(host);
await chat.send('Hello');
\`\`\`

- *Italic*, __bold__ and ~~struck~~ text work too.
- See [Svelte](https://svelte.dev) for more.`;

const PROMOTIONS = [
	{
		Title: 'Theme tokens',
		Url: '/',
		BriefDescription: 'How the --ui-* tokens brand every component.'
	},
	{
		Title: 'Textbox',
		Url: '/components/textbox',
		BriefDescription: 'The input the composer uses.'
	},
	{ Title: 'Hidden: unsafe address', Url: 'javascript:void(0)', BriefDescription: null }
];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createMockChatFetch(options: MockChatOptions = {}): typeof fetch {
	const sessions: Session[] = [];
	let nextId = 1;

	const json = (value: unknown, status = 200) =>
		new Response(JSON.stringify(value), {
			status,
			headers: { 'Content-Type': 'application/json' }
		});

	function stream(session: Session, question: string, signal: AbortSignal | null): Response {
		const encoder = new TextEncoder();
		const firstQuestion = session.messages.length === 0;
		const answer = SAMPLE_ANSWER.replace('{topic}', question.slice(0, 60));
		const message = {
			id: nextId++,
			userMessage: question,
			assistantResponse: '',
			timestamp: new Date().toISOString()
		};
		session.messages.push(message);
		session.lastMessageDate = message.timestamp;

		const events: string[] = [];
		if (firstQuestion) events.push(JSON.stringify({ promotions: PROMOTIONS }));
		for (const token of answer.match(/\S+\s*|\s+/g) ?? []) events.push(JSON.stringify({ token }));
		events.push('[DONE]');
		if (firstQuestion) events.push(JSON.stringify({ title: question.slice(0, 40) }));

		const body = new ReadableStream<Uint8Array>({
			async start(controller) {
				await wait(600);
				for (const event of events) {
					if (signal?.aborted) break;
					const text = `data: ${event}\n\n`;
					// Two chunks per event, split mid-line.
					const cut = Math.ceil(text.length / 2);
					controller.enqueue(encoder.encode(text.slice(0, cut)));
					controller.enqueue(encoder.encode(text.slice(cut)));
					const parsed = event.startsWith('{') ? JSON.parse(event) : null;
					if (parsed?.token) message.assistantResponse += parsed.token;
					if (parsed?.title) session.title = parsed.title;
					await wait(25);
				}
				controller.close();
			}
		});
		return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
	}

	return async (input, init) => {
		const url = new URL(String(input), 'http://localhost');
		const path = url.pathname.replace(/^\/api\/chat/, '');
		const method = init?.method ?? 'GET';
		const headers = new Headers(init?.headers);
		const body = typeof init?.body === 'string' ? init.body : null;
		options.onrequest?.({ method, path, auth: headers.get('Authorization'), body });
		await wait(150);

		if (method === 'GET' && path === '/sessions') {
			return json(
				[...sessions]
					.filter((s) => s.messages.length > 0)
					.sort((a, b) => b.lastMessageDate.localeCompare(a.lastMessageDate))
					.map(({ id, title, lastMessageDate }) => ({
						id,
						title,
						lastMessageDate,
						isActive: true
					}))
			);
		}
		if (method === 'POST' && path === '/sessions') {
			const session: Session = {
				id: nextId++,
				title: 'New chat',
				lastMessageDate: new Date().toISOString(),
				wasHelpful: null,
				messages: []
			};
			sessions.push(session);
			return json({ id: session.id, title: session.title });
		}
		const one = /^\/sessions\/(\d+)$/.exec(path);
		if (method === 'GET' && one) {
			const session = sessions.find((s) => s.id === Number(one[1]));
			if (!session) return new Response('Not found', { status: 404 });
			return json({ ...session, isActive: true });
		}
		if (method === 'POST' && path === '/messages') {
			if (options.failMessages?.()) return new Response('Server error', { status: 500 });
			const { sessionId, message } = JSON.parse(body ?? '{}');
			const session = sessions.find((s) => s.id === sessionId);
			if (!session) return new Response('Not found', { status: 404 });
			if (!message) return new Response('Empty message', { status: 400 });
			return stream(session, message, init?.signal ?? null);
		}
		const feedback = /^\/sessions\/(\d+)\/feedback$/.exec(path);
		if (method === 'POST' && feedback) {
			const session = sessions.find((s) => s.id === Number(feedback[1]));
			if (!session) return new Response('Not found', { status: 404 });
			session.wasHelpful = JSON.parse(body ?? '{}').wasHelpful ?? null;
			return json({ success: true });
		}
		return new Response('Not found', { status: 404 });
	};
}
