<script module lang="ts">
	export interface TimePickerProps {
		/** Label text displayed above the picker */
		label?: string;
		/** Disable the time picker */
		disabled?: boolean;
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/** CSS classes for the container element */
		containerClass?: string;
		/** Selected time value in HH:mm:ss format (bindable). Accepts HH:mm or HH:mm:ss on input; always emits HH:mm:ss. */
		value?: string | undefined;
		/** Use rounded time increments */
		rounded?: boolean;
		/** Minimum selectable time */
		minDate?: string | undefined;
		/** Maximum selectable time */
		maxDate?: string | undefined;
		/** Currently selected date (for date-time combinations) */
		selectedDate?: string | undefined;
		/** Callback when selected time changes */
		onchange?: (time: string | undefined) => void;
	}
</script>

<script lang="ts">
	import dayjs from '#lib/util/dayjs.js';
	import Button from '#lib/ui/Button.svelte';
	import Number from './Number.svelte';
	import { themeState } from '#lib/theme.svelte.js';

	let {
		label,
		disabled,
		required,
		containerClass,
		value = $bindable(undefined),
		onchange,
		rounded,
		minDate,
		maxDate,
		selectedDate
	}: TimePickerProps = $props();

	const uid = $props.id();
	const labelId = `${uid}-label`;

	let time: dayjs.Dayjs = $derived(value ? dayjs(value, ['HH:mm:ss', 'HH:mm']) : dayjs());

	let amPm: 'am' | 'pm' = $derived(time.hour() >= 12 ? 'pm' : 'am');
	let hours: number = $derived(time.hour() % 12 == 0 ? 12 : time.hour() % 12);
	let minutes: number = $derived(time.minute());

	/** Visible and spoken names of the current period and the one the toggle switches to */
	let periodLabel = $derived(amPm === 'am' ? 'AM' : 'PM');
	let otherPeriodLabel = $derived(amPm === 'am' ? 'PM' : 'AM');

	// Calculate time constraints based on selected date
	const isMinDateSelected = $derived(
		selectedDate && minDate && dayjs(selectedDate).isSame(dayjs(minDate), 'day')
	);
	const isMaxDateSelected = $derived(
		selectedDate && maxDate && dayjs(selectedDate).isSame(dayjs(maxDate), 'day')
	);

	const minHour = $derived.by(() => {
		if (!isMinDateSelected || !minDate) return 1;
		const minTime = dayjs(minDate);
		const minHour24 = minTime.hour();
		const isPM = amPm === 'pm';

		if (isPM) {
			// PM: min hour is 12 (noon) or later
			return minHour24 >= 12 ? (minHour24 === 12 ? 12 : minHour24 - 12) : 1;
		} else {
			// AM: min hour is before noon
			return minHour24 < 12 ? (minHour24 === 0 ? 12 : minHour24) : 12;
		}
	});

	const maxHour = $derived.by(() => {
		if (!isMaxDateSelected || !maxDate) return 12;
		const maxTime = dayjs(maxDate);
		const maxHour24 = maxTime.hour();
		const isPM = amPm === 'pm';

		if (isPM) {
			// PM: max hour is noon or later
			return maxHour24 >= 12 ? (maxHour24 === 12 ? 12 : maxHour24 - 12) : 1;
		} else {
			// AM: max hour is before noon
			return maxHour24 < 12 ? (maxHour24 === 0 ? 12 : maxHour24) : 12;
		}
	});

	const minMinute = $derived.by(() => {
		if (!isMinDateSelected || !minDate) return 0;
		const minTime = dayjs(minDate);
		const minHour24 = minTime.hour();
		const currentHour24 =
			amPm === 'pm' ? (hours === 12 ? 12 : hours + 12) : hours === 12 ? 0 : hours;

		// Only apply minute constraint if we're on the same hour
		return minHour24 === currentHour24 ? minTime.minute() : 0;
	});

	const maxMinute = $derived.by(() => {
		if (!isMaxDateSelected || !maxDate) return 59;
		const maxTime = dayjs(maxDate);
		const maxHour24 = maxTime.hour();
		const currentHour24 =
			amPm === 'pm' ? (hours === 12 ? 12 : hours + 12) : hours === 12 ? 0 : hours;

		// Only apply minute constraint if we're on the same hour
		return maxHour24 === currentHour24 ? maxTime.minute() : 59;
	});

	// Check if AM/PM switch should be disabled
	const isAmPmDisabled = $derived.by(() => {
		if (disabled) return true;

		// If min date is selected, check if switching to AM would be invalid
		if (isMinDateSelected && minDate) {
			const minTime = dayjs(minDate);
			const minHour24 = minTime.hour();

			// If min time is PM and we're currently on PM, can't switch to AM
			if (amPm === 'pm' && minHour24 >= 12) {
				return true;
			}
		}

		// If max date is selected, check if switching to PM would be invalid
		if (isMaxDateSelected && maxDate) {
			const maxTime = dayjs(maxDate);
			const maxHour24 = maxTime.hour();

			// If max time is AM and we're currently on AM, can't switch to PM
			if (amPm === 'am' && maxHour24 < 12) {
				return true;
			}
		}

		return false;
	});

	let UpdateTime = () => {
		if (hours && minutes !== undefined) {
			let hour24 = hours;
			if (amPm === 'pm' && hours !== 12) {
				hour24 += 12;
			} else if (amPm === 'am' && hours === 12) {
				hour24 = 0;
			}

			const timeString = `${hour24.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:00`;
			onchange?.(timeString);
			value = timeString;
			return;
		}
		value = dayjs().format('HH:mm:ss');
	};

	if (value === undefined) {
		UpdateTime();
	}
</script>

<div class="element-container {rounded && 'rounded'} {containerClass}">
	<div class="mb-1" id={labelId}>{label}</div>
	<div
		class="d-flex justify-content-between align-items-center"
		role="group"
		aria-labelledby={label ? labelId : undefined}
		aria-label={label ? undefined : 'Time'}
	>
		<div class="time-container d-flex justify-content-between align-items-center flex-grow-1 gap-1">
			<Number
				{disabled}
				{required}
				aria-label="Hours"
				bind:value={hours}
				min={minHour}
				max={maxHour}
				onchange={() => {
					UpdateTime();
				}}
			/>
			<span aria-hidden="true">:</span>
			<Number
				{disabled}
				{required}
				aria-label="Minutes"
				bind:value={minutes}
				min={minMinute}
				max={maxMinute}
				onchange={() => {
					UpdateTime();
				}}
			/>
		</div>
		<div class="am-pm-container">
			<Button
				disabled={isAmPmDisabled}
				ariaLabel={`Period ${periodLabel}, switch to ${otherPeriodLabel}`}
				onclick={() => {
					amPm = amPm === 'am' ? 'pm' : 'am';
					UpdateTime();
				}}
				variant={themeState.isDarkMode ? 'accent' : 'primary'}
			>
				{periodLabel}
			</Button>
		</div>
	</div>
</div>

<style>
	.time-picker-container {
		border-radius: 1rem;
		overflow: hidden;
	}

	.time-container {
		background-color: #f8f9fa;
		border: 1px solid var(--border-color);
		border-top-left-radius: 0.5rem;
		border-bottom-left-radius: 0.5rem;

		:global(.number-container) {
			flex-grow: 1;

			:global(.number-input input) {
				text-align: center;
				background-color: #f8f9fa;
			}
		}
	}

	.time-container :global(.number) {
		border-radius: 0;
		border: none !important;
	}

	.time-container :global(.number-container:first-child .number:hover) {
		border-right: 1px solid var(--border-color) !important;
		background-color: rgba(var(--accent-text-color-rgb), 0.2) !important;
	}

	.time-container :global(.number-container:last-child .number:hover) {
		border-left: 1px solid var(--border-color) !important;
		background-color: rgba(var(--accent-text-color-rgb), 0.2) !important;
	}

	.time-container :global(.number-container:first-child .number) {
		border-top-left-radius: 0.5rem;
		border-bottom-left-radius: 0.5rem;
	}

	.am-pm-container :global(.pui-button) {
		border-radius: 0;
		border-top-right-radius: 0.5rem;
		border-bottom-right-radius: 0.5rem;
	}

	:global(.dark) {
		.time-container {
			background-color: #252529;

			:global(.number-container) {
				:global(.number-input input) {
					background-color: #252529;
				}
			}
		}

		.time-container :global(.number-container:first-child .number:hover) {
			background-color: rgba(var(--accent-text-color-rgb), 0.1) !important;
		}

		.time-container :global(.number-container:last-child .number:hover) {
			background-color: rgba(var(--accent-text-color-rgb), 0.1) !important;
		}
	}
</style>
