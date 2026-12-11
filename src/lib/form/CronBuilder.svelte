<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface CronBuilderProps {
		/** Label text displayed above the builder */
		label?: string;
		/** Cron expression value (bindable) */
		value?: string;
		/** Placeholder text */
		placeholder?: string;
		/** Additional CSS classes */
		class?: string;
		/** CSS classes for the container element */
		containerClass?: string;
		/** Disable the cron builder */
		disabled?: boolean;
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/** Show error state styling */
		showError?: boolean;
		/** Error message to display */
		errorText?: string;
		/** Rich tooltip content using a Svelte snippet */
		tooltipContent?: Snippet;
		/** Simple tooltip text */
		tooltipText?: string;
		/** Position of the tooltip */
		tooltipLocation?: 'top' | 'bottom' | 'left' | 'right';
		/** Callback when cron expression changes */
		onchange?: (expression: string) => void;
	}
</script>

<script lang="ts">
	import FormGroup from '#lib/form/FormGroup.svelte';
	import Select from '#lib/form/Select.svelte';
	import Number from '#lib/form/Number.svelte';
	import Checkbox from '#lib/form/Checkbox.svelte';
	import type { ComboBoxItem } from '#lib/models/ComboBoxItem.js';
	import { untrack } from 'svelte';
	import { CronParser, expandCronField } from '#lib/util/CronParser.js';

	let {
		label = 'Schedule',
		value = $bindable('0 0 * * *'),
		placeholder = '',
		class: classes = '',
		containerClass = '',
		disabled = false,
		required = false,
		showError = false,
		errorText = '',
		tooltipContent,
		tooltipText,
		tooltipLocation = 'top',
		onchange
	}: CronBuilderProps = $props();

	/** Base id: the outer FormGroup label is `{uid}-label`, its error text `{uid}-error` */
	const uid = $props.id();
	const errorId = $derived(showError && errorText ? `${uid}-error` : undefined);

	type FrequencyType = 'minute' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

	let frequency = $state<FrequencyType>('daily');
	/** The last expression read from or written to `value`, so our own updates aren't re-parsed */
	let syncedValue: string | undefined;

	// Minute settings
	let minuteInterval = $state(1);

	// Hourly settings
	let hourlyMinute = $state(0);
	let hourlyInterval = $state(1);

	// Daily settings
	let dailyHour = $state(0);
	let dailyMinute = $state(0);
	let dailyInterval = $state(1);

	// Weekly settings
	let weeklyDays = $state<number[]>([1]); // 0=Sunday, 1=Monday, etc.
	let weeklyHour = $state(0);
	let weeklyMinute = $state(0);

	// Monthly settings
	let monthlyDay = $state(1);
	let monthlyHour = $state(0);
	let monthlyMinute = $state(0);

	// Yearly settings
	let yearlyMonth = $state(1);
	let yearlyDay = $state(1);
	let yearlyHour = $state(0);
	let yearlyMinute = $state(0);

	// Custom settings
	let customMinute = $state('*');
	let customHour = $state('*');
	let customDayOfMonth = $state('*');
	let customMonth = $state('*');
	let customDayOfWeek = $state('*');

	const frequencyOptions: ComboBoxItem[] = [
		{ label: 'Every Minute', value: 'minute' },
		{ label: 'Hourly', value: 'hourly' },
		{ label: 'Daily', value: 'daily' },
		{ label: 'Weekly', value: 'weekly' },
		{ label: 'Monthly', value: 'monthly' },
		{ label: 'Yearly', value: 'yearly' },
		{ label: 'Custom', value: 'custom' }
	];

	const dayOptions: ComboBoxItem[] = Array.from({ length: 31 }, (_, i) => ({
		label: String(i + 1),
		value: String(i + 1)
	}));

	const hourOptions: ComboBoxItem[] = Array.from({ length: 24 }, (_, i) => ({
		label: i.toString().padStart(2, '0'),
		value: String(i)
	}));

	const minuteOptions: ComboBoxItem[] = Array.from({ length: 60 }, (_, i) => ({
		label: i.toString().padStart(2, '0'),
		value: String(i)
	}));

	const monthOptions: ComboBoxItem[] = [
		{ label: 'January', value: '1' },
		{ label: 'February', value: '2' },
		{ label: 'March', value: '3' },
		{ label: 'April', value: '4' },
		{ label: 'May', value: '5' },
		{ label: 'June', value: '6' },
		{ label: 'July', value: '7' },
		{ label: 'August', value: '8' },
		{ label: 'September', value: '9' },
		{ label: 'October', value: '10' },
		{ label: 'November', value: '11' },
		{ label: 'December', value: '12' }
	];

	const weekDays = [
		{ label: 'Sunday', value: 0 },
		{ label: 'Monday', value: 1 },
		{ label: 'Tuesday', value: 2 },
		{ label: 'Wednesday', value: 3 },
		{ label: 'Thursday', value: 4 },
		{ label: 'Friday', value: 5 },
		{ label: 'Saturday', value: 6 }
	];

	function generateExpression(): string {
		let expr = '';

		switch (frequency) {
			case 'minute':
				expr = `${every(minuteInterval)} * * * *`;
				break;

			case 'hourly':
				expr = `${hourlyMinute} ${every(hourlyInterval)} * * *`;
				break;

			case 'daily':
				expr = `${dailyMinute} ${dailyHour} ${every(dailyInterval)} * *`;
				break;

			case 'weekly':
				expr = `${weeklyMinute} ${weeklyHour} * * ${formatDays(weeklyDays)}`;
				break;

			case 'monthly':
				expr = `${monthlyMinute} ${monthlyHour} ${monthlyDay} * *`;
				break;

			case 'yearly':
				expr = `${yearlyMinute} ${yearlyHour} ${yearlyDay} ${yearlyMonth} *`;
				break;

			case 'custom':
				expr = `${customMinute} ${customHour} ${customDayOfMonth} ${customMonth} ${customDayOfWeek}`;
				break;
		}

		return expr;
	}

	/** `*` for every unit, else a step such as `*\/15` */
	function every(interval: number): string {
		return interval > 1 ? `*/${interval}` : '*';
	}

	/** Weekdays as a compact list: runs of three or more become ranges, e.g. `1-5` or `0,2-4,6` */
	function formatDays(days: number[]): string {
		const sorted = [...new Set(days)].sort((a, b) => a - b);
		if (sorted.length === 0) return '*';
		const parts: string[] = [];
		for (let i = 0; i < sorted.length;) {
			let j = i;
			while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
			if (j - i >= 2) parts.push(`${sorted[i]}-${sorted[j]}`);
			else parts.push(...sorted.slice(i, j + 1).map(String));
			i = j + 1;
		}
		return parts.join(',');
	}

	/** A plain number within range (no `*`, lists, ranges or steps), else null */
	function plain(field: string, min: number, max: number): number | null {
		if (!/^\d+$/.test(field)) return null;
		const n = parseInt(field, 10);
		return n >= min && n <= max ? n : null;
	}

	/** The interval of `*` (1) or `*\/n`, else null */
	function interval(field: string, max: number): number | null {
		if (field === '*') return 1;
		const match = /^\*\/(\d+)$/.exec(field);
		const n = match ? parseInt(match[1], 10) : NaN;
		return n >= 1 && n <= max ? n : null;
	}

	function parseExpression(expr: string) {
		if (!expr) return;

		const parts = expr.trim().split(/\s+/);
		if (parts.length !== 5) return;

		const [min, hour, dayOfMonth, month, dayOfWeek] = parts;
		const minute = plain(min, 0, 59);
		const hr = plain(hour, 0, 23);
		const anyDay = dayOfMonth === '*' && month === '*' && dayOfWeek === '*';
		const days =
			month === '*' && dayOfMonth === '*' && dayOfWeek !== '*'
				? expandCronField(dayOfWeek, 'dayOfWeek')
				: null;

		// Pick the preset that reproduces the expression; anything else is Custom
		if (interval(min, 59) !== null && hour === '*' && anyDay) {
			frequency = 'minute';
			minuteInterval = interval(min, 59)!;
		} else if (minute !== null && interval(hour, 23) !== null && anyDay) {
			frequency = 'hourly';
			hourlyMinute = minute;
			hourlyInterval = interval(hour, 23)!;
		} else if (
			minute !== null &&
			hr !== null &&
			interval(dayOfMonth, 31) !== null &&
			month === '*' &&
			dayOfWeek === '*'
		) {
			frequency = 'daily';
			dailyMinute = minute;
			dailyHour = hr;
			dailyInterval = interval(dayOfMonth, 31)!;
		} else if (minute !== null && hr !== null && days) {
			frequency = 'weekly';
			weeklyMinute = minute;
			weeklyHour = hr;
			weeklyDays = days;
		} else if (
			minute !== null &&
			hr !== null &&
			plain(dayOfMonth, 1, 31) !== null &&
			month === '*' &&
			dayOfWeek === '*'
		) {
			frequency = 'monthly';
			monthlyMinute = minute;
			monthlyHour = hr;
			monthlyDay = plain(dayOfMonth, 1, 31)!;
		} else if (
			minute !== null &&
			hr !== null &&
			plain(dayOfMonth, 1, 31) !== null &&
			plain(month, 1, 12) !== null &&
			dayOfWeek === '*'
		) {
			frequency = 'yearly';
			yearlyMinute = minute;
			yearlyHour = hr;
			yearlyDay = plain(dayOfMonth, 1, 31)!;
			yearlyMonth = plain(month, 1, 12)!;
		} else {
			frequency = 'custom';
			customMinute = min;
			customHour = hour;
			customDayOfMonth = dayOfMonth;
			customMonth = month;
			customDayOfWeek = dayOfWeek;
		}
	}

	function toggleWeekday(day: number) {
		if (weeklyDays.includes(day)) {
			weeklyDays = weeklyDays.filter((d) => d !== day);
		} else {
			weeklyDays = [...weeklyDays, day];
		}
	}

	// Read the expression on mount and whenever the bound value changes from outside
	$effect(() => {
		const current = value;
		untrack(() => {
			if (current === syncedValue) return;
			syncedValue = current;
			parseExpression(current);
		});
	});

	// Switching to Custom starts from the current expression rather than `* * * * *`
	let lastFrequency: FrequencyType | undefined;
	$effect(() => {
		const current = frequency;
		untrack(() => {
			if (current === 'custom' && lastFrequency !== undefined && lastFrequency !== 'custom') {
				const parts = value.trim().split(/\s+/);
				if (parts.length === 5) {
					[customMinute, customHour, customDayOfMonth, customMonth, customDayOfWeek] = parts;
				}
			}
			lastFrequency = current;
		});
	});

	// Generate expression when settings change
	$effect(() => {
		// Track dependencies
		frequency;
		minuteInterval;
		hourlyMinute;
		hourlyInterval;
		dailyHour;
		dailyMinute;
		dailyInterval;
		weeklyDays;
		weeklyHour;
		weeklyMinute;
		monthlyDay;
		monthlyHour;
		monthlyMinute;
		yearlyMonth;
		yearlyDay;
		yearlyHour;
		yearlyMinute;
		customMinute;
		customHour;
		customDayOfMonth;
		customMonth;
		customDayOfWeek;

		untrack(() => {
			const expr = generateExpression();
			syncedValue = expr;
			if (expr === value) return;
			value = expr;
			onchange?.(expr);
		});
	});

	function getHumanReadable(): string {
		switch (frequency) {
			case 'minute':
				return minuteInterval === 1 ? 'Every minute' : `Every ${minuteInterval} minutes`;

			case 'hourly':
				const hrText = hourlyInterval === 1 ? 'hour' : `${hourlyInterval} hours`;
				return `Every ${hrText} at minute ${hourlyMinute}`;

			case 'daily':
				const dayText = dailyInterval === 1 ? 'day' : `${dailyInterval} days`;
				return `Every ${dayText} at ${dailyHour.toString().padStart(2, '0')}:${dailyMinute.toString().padStart(2, '0')}`;

			case 'weekly':
				const dayNames =
					weeklyDays.length > 0
						? [...weeklyDays]
								.sort((a, b) => a - b)
								.map((d) => weekDays.find((wd) => wd.value === d)?.label)
								.join(', ')
						: 'day';
				return `Every ${dayNames} at ${weeklyHour.toString().padStart(2, '0')}:${weeklyMinute.toString().padStart(2, '0')}`;

			case 'monthly':
				return `Day ${monthlyDay} of every month at ${monthlyHour.toString().padStart(2, '0')}:${monthlyMinute.toString().padStart(2, '0')}`;

			case 'yearly':
				const monthName = monthOptions.find((m) => m.value === yearlyMonth.toString())?.label;
				return `${monthName} ${yearlyDay} at ${yearlyHour.toString().padStart(2, '0')}:${yearlyMinute.toString().padStart(2, '0')}`;

			case 'custom':
				return value;

			default:
				return value;
		}
	}
</script>

<!-- Composite widget: the label names the group, not a single control -->
<FormGroup
	id={uid}
	labelFor={false}
	{label}
	{required}
	{showError}
	{errorText}
	{tooltipContent}
	{tooltipText}
	{tooltipLocation}
	class={containerClass}
>
	<div
		class="cron-builder {classes}"
		class:disabled
		role="group"
		aria-labelledby={label ? `${uid}-label` : undefined}
		aria-describedby={errorId}
	>
		<div class="cron-frequency">
			<Select label="Frequency" bind:value={frequency} options={frequencyOptions} {disabled} />
		</div>

		<div class="cron-settings">
			{#if frequency === 'minute'}
				<Number
					label="Interval (minutes)"
					bind:value={minuteInterval}
					min={1}
					max={59}
					{disabled}
				/>
			{:else if frequency === 'hourly'}
				<Number label="Interval (hours)" bind:value={hourlyInterval} min={1} max={23} {disabled} />
				<Number label="At minute" bind:value={hourlyMinute} min={0} max={59} {disabled} />
			{:else if frequency === 'daily'}
				<Number label="Interval (days)" bind:value={dailyInterval} min={1} max={31} {disabled} />
				<Number label="Hour" bind:value={dailyHour} min={0} max={23} {disabled} />
				<Number label="Minute" bind:value={dailyMinute} min={0} max={59} {disabled} />
			{:else if frequency === 'weekly'}
				<div class="weekday-selector">
					<span class="weekday-label" id="{uid}-days-label">Days of Week</span>
					<div class="weekday-buttons" role="group" aria-labelledby="{uid}-days-label">
						{#each weekDays as day}
							<button
								type="button"
								class="weekday-btn"
								class:selected={weeklyDays.includes(day.value)}
								aria-pressed={weeklyDays.includes(day.value)}
								aria-label={day.label}
								onclick={() => toggleWeekday(day.value)}
								{disabled}
							>
								{day.label.substring(0, 3)}
							</button>
						{/each}
					</div>
				</div>
				<Number label="Hour" bind:value={weeklyHour} min={0} max={23} {disabled} />
				<Number label="Minute" bind:value={weeklyMinute} min={0} max={59} {disabled} />
			{:else if frequency === 'monthly'}
				<Number label="Day of Month" bind:value={monthlyDay} min={1} max={31} {disabled} />
				<Number label="Hour" bind:value={monthlyHour} min={0} max={23} {disabled} />
				<Number label="Minute" bind:value={monthlyMinute} min={0} max={59} {disabled} />
			{:else if frequency === 'yearly'}
				<Number label="Month" bind:value={yearlyMonth} min={1} max={12} {disabled} />
				<Number label="Day" bind:value={yearlyDay} min={1} max={31} {disabled} />
				<Number label="Hour" bind:value={yearlyHour} min={0} max={23} {disabled} />
				<Number label="Minute" bind:value={yearlyMinute} min={0} max={59} {disabled} />
			{:else if frequency === 'custom'}
				<div class="custom-inputs">
					<FormGroup label="Minute" id="{uid}-minute">
						<input
							id="{uid}-minute"
							type="text"
							bind:value={customMinute}
							{disabled}
							class="form-control"
							placeholder="0-59, *, */5"
						/>
					</FormGroup>
					<FormGroup label="Hour" id="{uid}-hour">
						<input
							id="{uid}-hour"
							type="text"
							bind:value={customHour}
							{disabled}
							class="form-control"
							placeholder="0-23, *, */2"
						/>
					</FormGroup>
					<FormGroup label="Day of Month" id="{uid}-day-of-month">
						<input
							id="{uid}-day-of-month"
							type="text"
							bind:value={customDayOfMonth}
							{disabled}
							class="form-control"
							placeholder="1-31, *, */5"
						/>
					</FormGroup>
					<FormGroup label="Month" id="{uid}-month">
						<input
							id="{uid}-month"
							type="text"
							bind:value={customMonth}
							{disabled}
							class="form-control"
							placeholder="1-12, *, JAN-DEC"
						/>
					</FormGroup>
					<FormGroup label="Day of Week" id="{uid}-day-of-week">
						<input
							id="{uid}-day-of-week"
							type="text"
							bind:value={customDayOfWeek}
							{disabled}
							class="form-control"
							placeholder="0-6, *, SUN-SAT"
						/>
					</FormGroup>
				</div>
			{/if}
		</div>

		<div class="cron-output">
			<div class="cron-expression">
				<span class="cron-label">CRON Expression</span>
				<code>{value}</code>
			</div>
			<div class="cron-readable">
				<span class="cron-label">Description</span>
				<!-- Announce the schedule as settings change -->
				<div class="readable-text" aria-live="polite">{getHumanReadable()}</div>
			</div>
			<div class="cron-next-run">
				<span class="cron-label">Next Run</span>
				<div class="next-run-text">{CronParser.getNextRunDescription(value)}</div>
			</div>
		</div>
	</div>
</FormGroup>

<style>
	.cron-builder {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.cron-builder.disabled {
		opacity: 0.6;
		pointer-events: none;
	}

	.cron-frequency {
		width: 100%;
	}

	.cron-settings {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12.5rem, 1fr));
		gap: 1rem;
	}

	.weekday-selector {
		grid-column: 1 / -1;
	}

	.weekday-label {
		display: block;
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--text-color);
		margin-bottom: 0.5rem;
	}

	.weekday-buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.weekday-btn {
		padding: 0.5rem 1rem;
		border: 1px solid var(--border-color);
		background: var(--input-bg);
		color: var(--text-color);
		border-radius: var(--ui-radius-sm);
		cursor: pointer;
		font-size: 0.875rem;
		font-weight: 500;
		transition: all 0.2s;
	}

	.weekday-btn:hover:not(:disabled) {
		background: rgba(var(--ui-primary-rgbc), 0.05);
		border-color: var(--ui-primary);
	}

	.weekday-btn.selected {
		background: var(--ui-primary);
		color: var(--ui-primary-contrast-color);
		border-color: var(--ui-primary);
	}

	.weekday-btn:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: 2px;
	}

	.weekday-btn:disabled {
		cursor: not-allowed;
	}

	.custom-inputs {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8.125rem, 1fr));
		gap: 1rem;
		grid-column: 1 / -1;
	}

	.form-control {
		width: 100%;
		padding: 0.5rem;
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		background: var(--input-bg);
		color: var(--text-color);
		font-size: 0.875rem;
	}

	.form-control:focus {
		outline: none;
		border-color: var(--ui-primary);
	}

	.form-control:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: 1px;
	}

	.form-control:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.cron-output {
		display: grid;
		grid-template-columns: 1fr 1fr 1fr;
		gap: 1rem;
		padding: 1rem;
		background: rgba(var(--ui-primary-rgbc), 0.05);
		border-radius: var(--ui-radius);
		border: 1px solid var(--border-color);
	}

	.cron-expression,
	.cron-readable,
	.cron-next-run {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.cron-output .cron-label {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.cron-expression code {
		font-family: 'Courier New', monospace;
		font-size: 0.875rem;
		padding: 0.5rem;
		background: var(--input-bg);
		border: 1px solid var(--border-color);
		border-radius: 0.25rem;
		color: var(--ui-primary-text-color);
		font-weight: 600;
	}

	.readable-text,
	.next-run-text {
		font-size: 0.875rem;
		color: var(--text-color);
		padding: 0.5rem;
		background: var(--input-bg);
		border: 1px solid var(--border-color);
		border-radius: 0.25rem;
	}

	:global(.dark) .weekday-btn:hover:not(:disabled) {
		background: rgba(var(--ui-accent-rgbc), 0.1);
		border-color: var(--ui-accent);
	}

	:global(.dark) .weekday-btn.selected {
		background: var(--ui-accent);
		color: var(--ui-accent-contrast-color);
		border-color: var(--ui-accent);
	}

	:global(.dark) .cron-output {
		background: rgba(var(--ui-accent-rgbc), 0.05);
	}

	:global(.dark) .cron-expression code {
		color: var(--ui-accent);
	}

	@media (max-width: 1024px) {
		.cron-output {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 768px) {
		.cron-settings {
			grid-template-columns: 1fr;
		}

		.custom-inputs {
			grid-template-columns: 1fr;
		}
	}
</style>
