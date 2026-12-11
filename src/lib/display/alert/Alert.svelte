<script lang="ts">
	import Icon from '#lib/icon/Icon.svelte';

	import warningSvg from '#lib/icon/alert-triangle.svg?raw';
	import dangerSvg from '#lib/icon/alert-octagon.svg?raw';
	import type { AlertVariant } from './AlertVariant.js';
	import type { Snippet } from 'svelte';

	export interface AlertProps {
		/** Title text displayed in the alert header */
		title?: string;
		/** Visual style variant of the alert */
		variant?: AlertVariant;
		/** Additional CSS classes */
		class?: string;
		/** Alert content */
		children: Snippet;
		/**
		 * Live-region role, for alerts that appear or change while the page is open.
		 * `'alert'` interrupts the screen reader (errors, time-sensitive problems); `'status'` is
		 * announced politely (confirmations, progress). Leave unset for alerts that are part of the
		 * page from the start. `role="alert"` is announced when the alert is inserted; for
		 * `'status'`, keep the alert rendered and change its content so the update is announced.
		 */
		role?: 'alert' | 'status';
		/**
		 * Visually hidden text read before the content, so screen reader users get the severity the
		 * colour and icon show. Defaults to `'Warning'` for `warning`, `'Error'` for `danger` and
		 * nothing for `default`. Pass `''` to omit it (e.g. when the title already says it).
		 */
		severityLabel?: string;
	}

	let {
		title = '',
		variant = 'default',
		class: classes = '',
		children,
		role,
		severityLabel
	}: AlertProps = $props();

	const iconSvg = $derived(
		variant === 'warning' ? warningSvg : variant === 'danger' ? dangerSvg : undefined
	);

	const severityText = $derived(
		severityLabel ?? (variant === 'warning' ? 'Warning' : variant === 'danger' ? 'Error' : '')
	);
</script>

<div
	class="alert {classes}
	{variant === 'warning' && 'warning'}
	{variant === 'danger' && 'danger'}"
	{role}
>
	{#if iconSvg}
		<div class="icon">
			<Icon svg={iconSvg} size="1.25rem" label="" />
		</div>
	{/if}
	<div>
		{#if severityText}
			<span class="sr-only">{severityText}: </span>
		{/if}
		{#if title}
			<div class="alert-title">{title}</div>
		{/if}
		{@render children?.()}
	</div>
</div>

<style>
	.alert {
		display: flex;
		border-radius: var(--ui-radius);
		padding: 0.5rem;
		background: rgba(var(--ui-accent-rgbc), 0.3);
		border: 1px solid var(--ui-accent);
		color: var(--text-color);

		.icon {
			width: 1.25rem;
			padding-top: 0.15rem;
			margin-right: 0.75rem;
		}

		.alert-title {
			margin-bottom: 0.25rem;
			font-weight: 700;
		}

		.alert-title,
		.icon {
			color: var(--ui-primary-text-color);
		}
	}

	.alert.danger {
		background: #f8d7da;
		color: #58151c;
		border: 1px solid #f1aeb5;

		.alert-title,
		.icon {
			color: #58151c;
		}
	}

	.alert.warning {
		background: #fff3cd;
		color: #664d03;
		border: 1px solid #ffe69c;

		.alert-title,
		.icon {
			color: #664d03;
		}
	}

	:global(.dark) {
		.alert {
			background: rgba(var(--ui-primary-rgbc), 0.3);
			border-color: var(--ui-primary);

			.alert-title,
			.icon {
				color: var(--white);
			}
		}

		.alert.danger {
			background: #2c0b0e;
			color: #ea868f;
			border-color: #842029;

			.alert-title,
			.icon {
				color: #ea868f;
			}
		}

		.alert.warning {
			background: #332701;
			color: #fff3cd;
			border-color: #997404;

			.alert-title,
			.icon {
				color: #fff3cd;
			}
		}
	}
</style>
