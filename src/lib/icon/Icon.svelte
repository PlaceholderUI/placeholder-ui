<script lang="ts">
	export interface IconProps {
		/** Raw SVG HTML string. Do NOT use external/user input - it will be executed in the browser */
		svg: string;
		/** Stroke color for the icon */
		stroke?: string;
		/** Fill color for the icon */
		fill?: string;
		/** Size of the icon (width and height) */
		size?: string;
		/** Flip the icon horizontally */
		flip?: boolean;
		/** Additional CSS classes */
		class?: string;
		/**
		 * Accessible name for a meaningful icon (one that conveys information on its own).
		 * When set, the icon is exposed as `role="img"` with this name. When omitted, the name falls
		 * back to the name the SVG gives itself: `aria-labelledby` / `aria-label` on its root `<svg>`,
		 * else its `<title>`, else its `<text>` content (e.g. a wordmark logo); an SVG with none of
		 * these (or with `aria-hidden="true"` on its root) is decorative and hidden from assistive technology (`aria-hidden="true"`),
		 * so the surrounding control must provide its own accessible name. Pass `label=""` to hide
		 * the icon even when its SVG carries text.
		 */
		label?: string;
	}

	let {
		svg,
		stroke = 'currentColor',
		fill = 'none',
		size = '',
		flip = false,
		class: classes = '',
		label
	}: IconProps = $props();

	const ENTITIES: Record<string, string> = {
		amp: '&',
		lt: '<',
		gt: '>',
		quot: '"',
		apos: "'",
		nbsp: ' '
	};

	/** Plain text of an SVG markup fragment: tags stripped, entities decoded, whitespace collapsed. */
	function plainText(markup: string): string {
		return markup
			.replace(/<[^>]*>/g, '')
			.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
				if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? entity;
				const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : +code.slice(1);
				return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : entity;
			})
			.replace(/\s+/g, ' ')
			.trim();
	}

	/** Value of attribute `name` in an opening tag, or undefined when the tag doesn't have it. */
	function attr(tag: string, name: string): string | undefined {
		const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
		return m ? (m[1] ?? m[2]) : undefined;
	}

	/** Text content of the element with this id inside the SVG markup ('' when not found). */
	function textOfId(markup: string, id: string): string {
		const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const re = new RegExp(
			`<([\\w:-]+)\\b[^>]*\\sid\\s*=\\s*["']${escaped}["'][^>]*>([\\s\\S]*?)<\\/\\1>`,
			'i'
		);
		return plainText(markup.match(re)?.[2] ?? '');
	}

	/**
	 * The text alternative an SVG carries itself, in accessible-name order: the root `<svg>`'s
	 * `aria-labelledby` (resolved within the SVG) or `aria-label`, else its first `<title>`, else its
	 * `<text>` content. A root `<svg aria-hidden="true">` marks the SVG as decorative ('').
	 */
	function svgOwnName(markup: string): string {
		const root = markup.match(/<svg\b[^>]*>/i)?.[0];
		if (root) {
			if (attr(root, 'aria-hidden')?.trim().toLowerCase() === 'true') return '';
			const labelledBy = attr(root, 'aria-labelledby');
			if (labelledBy) {
				const ids = labelledBy.trim().split(/\s+/);
				const byIds = ids
					.map((id) => textOfId(markup, id))
					.filter(Boolean)
					.join(' ');
				if (byIds) return byIds;
			}
			const ariaLabel = plainText(attr(root, 'aria-label') ?? '');
			if (ariaLabel) return ariaLabel;
		}
		const title = markup.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
		if (title) return plainText(title[1]);
		const texts = [...markup.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)];
		return plainText(texts.map((t) => t[1]).join(' '));
	}

	let sizeStyle = $derived(size ? `width:${size};height:${size};` : '');
	// An explicit label wins (`label=""` means decorative); otherwise keep the name the SVG gave
	// itself (root aria-labelledby/aria-label, <title> or <text>) before the icon was hidden, so e.g.
	// a logo link stays named.
	let name = $derived(label ?? svgOwnName(svg ?? ''));
	// Hide the inlined <svg> itself so only the wrapper's role/name (or aria-hidden) is exposed.
	let svgHtml = $derived((svg ?? '').replace(/<svg\b/i, '<svg aria-hidden="true"'));
</script>

<span
	style="--svg-stroke: {stroke}; --svg-fill: {fill}; {sizeStyle}"
	class={[`pui-icon ${classes}`, { flip }]}
	role={name ? 'img' : undefined}
	aria-label={name || undefined}
	aria-hidden={name ? undefined : 'true'}
>
	{@html svgHtml}
</span>

<style>
	.pui-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.pui-icon :global(svg) {
		width: 100%;
		height: 100%;
	}

	.pui-icon :global(svg:not(.icons-tabler-filled)) {
		stroke: var(--svg-stroke);
		fill: var(--svg-fill);
	}

	.flip {
		transform: scale(-1, 1);
	}

	.text-accent {
		stroke: var(--accent-color);
	}
</style>
