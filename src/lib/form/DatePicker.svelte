<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface DatePickerProps {
		/** Label text displayed above the input */
		label?: string;
		/** Disable the date picker */
		disabled?: boolean;
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/** CSS classes for the container element */
		containerClass?: string;
		/** Selected date value in ISO format (bindable) */
		value?: string | undefined;
		/** Minimum selectable date in ISO format */
		minDate?: string | undefined;
		/** Maximum selectable date in ISO format */
		maxDate?: string | undefined;
		/** Position of the tooltip */
		tooltipLocation?: 'top' | 'bottom' | 'left' | 'right';
		/** Rich tooltip content using a Svelte snippet */
		tooltipContent?: Snippet;
		/** Simple tooltip text */
		tooltipText?: string;
		/** Callback when selected date changes */
		onchange?: (date: string | undefined) => void;
	}
</script>

<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import Textbox from './Textbox.svelte';
	import { tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import dayjs from '#lib/util/dayjs.js';
	import { clickOutside } from '#lib/util/ClickOutside.js';
	import { floating } from '#lib/util/Floating.js';
	import { announce } from '#lib/util/Announce.js';
	import ActionIcon from '#lib/ui/ActionIcon.svelte';
	import { iconChevronLeft, iconChevronRight, iconX } from '#lib/icon/index.js';

	let {
		label,
		disabled,
		required,
		containerClass,
		value = $bindable(undefined),
		minDate,
		maxDate,
		tooltipLocation = 'top',
		tooltipContent,
		tooltipText,
		onchange
	}: DatePickerProps = $props();

	const days = [
		{ short: 'Mo', long: 'Monday' },
		{ short: 'Tu', long: 'Tuesday' },
		{ short: 'We', long: 'Wednesday' },
		{ short: 'Th', long: 'Thursday' },
		{ short: 'Fr', long: 'Friday' },
		{ short: 'Sa', long: 'Saturday' },
		{ short: 'Su', long: 'Sunday' }
	];

	const uid = $props.id();
	const calendarId = `${uid}-calendar`;
	const monthLabelId = `${uid}-month-label`;

	// Parse min and max dates
	const minDateParsed = $derived(minDate ? dayjs(minDate).startOf('date') : undefined);
	const maxDateParsed = $derived(maxDate ? dayjs(maxDate).startOf('date') : undefined);

	type DisplayedDateColor = 'normal' | 'red' | 'grey' | 'disabled';
	type DisplayedDate = {
		date: dayjs.Dayjs;
		text: string;
		color: DisplayedDateColor;
		isSelected: boolean;
		isDisabled: boolean;
	};

	const todayDate = dayjs().startOf('date');

	let selectedDate: dayjs.Dayjs | undefined = $state(undefined);

	$effect(() => {
		setDate(value ? dayjs(value) : undefined, false, true);
		if (selectedDate) {
			focusedMonth = selectedDate.startOf('month');
		}
	});

	let showRequiredRing = $state(false);
	// svelte-ignore state_referenced_locally
	let focusedMonth = $state((selectedDate ?? todayDate).startOf('month'));

	function startOfWeek(date: dayjs.Dayjs) {
		// We celebrate Monday as the one true start of the week in this household. NO exceptions
		return date.day(date.day() === 0 ? -6 : 1);
	}

	function endOfWeek(date: dayjs.Dayjs) {
		return date.day(date.day() === 6 ? 8 : 7);
	}

	function getFullWeekCount(month: dayjs.Dayjs) {
		const start = startOfWeek(month.date(1));
		const end = endOfWeek(month.date(month.daysInMonth()));
		const diff = end.diff(start, 'day', true);

		return Math.ceil(diff / 7) * 7;
	}

	function isDateInRange(date: dayjs.Dayjs) {
		if (minDateParsed && date.isBefore(minDateParsed)) return false;
		if (maxDateParsed && date.isAfter(maxDateParsed)) return false;
		return true;
	}

	function calculateDays(selectedDate: dayjs.Dayjs | undefined, focusedMonth: dayjs.Dayjs) {
		// Fill out the entire 7 day grid
		const length = getFullWeekCount(focusedMonth);

		const displayedDates: DisplayedDate[] = [];

		const startDate = startOfWeek(focusedMonth);

		for (let i = 0; i < length; i++) {
			const date = startDate.add(i, 'day');

			let color: DisplayedDateColor;
			let isDisabled = false;

			// Check if date is outside of min/max range
			if (!isDateInRange(date)) {
				color = 'disabled';
				isDisabled = true;
			} else if (!date.isSame(focusedMonth, 'month')) {
				color = 'grey';
			} else if (date.day() == 0 || date.day() == 6) {
				color = 'red';
			} else {
				color = 'normal';
			}

			displayedDates.push({
				date,
				text: date.date().toString(),
				color,
				isSelected: selectedDate !== undefined && selectedDate.isSame(date, 'date'),
				isDisabled
			});
		}

		return displayedDates;
	}

	function buildDayClasses(date: DisplayedDate) {
		let classes = [];

		if (date.isDisabled) {
			classes.push('disabled');
		} else if (date.color === 'red') {
			classes.push('text-red');
		} else if (date.color === 'grey') {
			classes.push('text-grey');
		}

		if (date.isSelected && !date.isDisabled) {
			classes.push('selected');
		} else {
			if (date.date.isSame(todayDate, 'date') && !date.isDisabled) {
				classes.push('today');
			}
		}

		return classes.join(' ');
	}

	function setDate(newDate: dayjs.Dayjs | undefined, fromTextbox: boolean, fromValue: boolean) {
		if (newDate === undefined && selectedDate === undefined) return;

		// Check if the new date is within the allowed range
		if (newDate !== undefined && !isDateInRange(newDate)) {
			// Don't set the date if it's outside the allowed range
			return;
		}

		const isSameDate =
			newDate !== undefined && selectedDate !== undefined && newDate.isSame(selectedDate, 'date');

		if (newDate === undefined || !newDate.isValid() || (isSameDate && !fromTextbox && !fromValue)) {
			value = undefined;
			selectedDate = undefined;
			readableDate = '';

			return;
		} else if (isSameDate) {
			return;
		}

		selectedDate = newDate;
		focusedMonth = newDate.startOf('month');

		value = newDate.format('YYYY-MM-DD');
		onchange?.(value);

		if (!fromTextbox) readableDate = newDate.format('D MMMM YYYY');
	}

	function incrementFocusedMonth(value: number) {
		focusedMonth = focusedMonth.add(value, 'month');
		announce(focusedMonth.format('MMMM YYYY'));
	}

	// -----------------------------
	// Control code

	let textboxElement: HTMLElement | undefined = $state(undefined);
	let containerElement: HTMLElement | undefined = $state(undefined);
	let calendarElement: HTMLElement | undefined = $state(undefined);
	let monthLabelElement: HTMLElement | undefined = $state(undefined);
	let readableDate: string = $state('');
	let showCalendar = $state(false);
	let showYearPicker = $state(false);
	/** Set while focus is moved back to the input on purpose, so that focus doesn't reopen the calendar */
	let suppressOpen = false;

	const calendarDays = $derived(calculateDays(selectedDate, focusedMonth));
	const weeks = $derived(
		Array.from({ length: Math.ceil(calendarDays.length / 7) }, (_, i) =>
			calendarDays.slice(i * 7, i * 7 + 7)
		)
	);

	/** Day the user last moved to with the keyboard; it keeps the tab stop while it is in view */
	let activeDate: dayjs.Dayjs | undefined = $state(undefined);

	/**
	 * The one day in the grid that is in the Tab order (roving tabindex): the day last moved to,
	 * else the selected day, else today, else the first enabled day of the shown month.
	 */
	const tabDate = $derived.by(() => {
		const usable = (date: dayjs.Dayjs | undefined) =>
			date !== undefined && date.isSame(focusedMonth, 'month') && isDateInRange(date);
		if (usable(activeDate)) return activeDate;
		if (usable(selectedDate)) return selectedDate;
		if (usable(todayDate)) return todayDate;
		const firstEnabled =
			calendarDays.find((day) => !day.isDisabled && day.date.isSame(focusedMonth, 'month')) ??
			calendarDays.find((day) => !day.isDisabled);
		return firstEnabled?.date;
	});

	function openCalendar() {
		if (!disabled) showCalendar = true;
	}

	function closeCalendar(returnFocus: boolean) {
		showCalendar = false;
		activeDate = undefined;
		if (returnFocus) focusTrigger();
	}

	/** Move focus back to the input without reopening the calendar */
	function focusTrigger() {
		const input = textboxElement;
		if (!input || document.activeElement === input) return;
		suppressOpen = true;
		input.focus();
		suppressOpen = false;
	}

	/** Open the calendar and move focus into it (Down Arrow on the input) */
	async function focusIntoCalendar() {
		openCalendar();
		await tick();
		const target = showYearPicker
			? (calendarElement?.querySelector<HTMLElement>(
					'.year-button[aria-pressed="true"]:not(:disabled)'
				) ?? calendarElement?.querySelector<HTMLElement>('.year-button:not(:disabled)'))
			: calendarElement?.querySelector<HTMLElement>('.day-button[tabindex="0"]');
		target?.focus();
	}

	/** Move the grid's tab stop and focus to `date`, clamped to min/max, changing month as needed */
	async function moveToDate(date: dayjs.Dayjs) {
		let next = date;
		if (minDateParsed && next.isBefore(minDateParsed)) next = minDateParsed;
		if (maxDateParsed && next.isAfter(maxDateParsed)) next = maxDateParsed;

		activeDate = next;
		if (!next.isSame(focusedMonth, 'month')) {
			focusedMonth = next.startOf('month');
			announce(focusedMonth.format('MMMM YYYY'));
		}

		await tick();
		calendarElement
			?.querySelector<HTMLElement>(`.day-button[data-date="${next.format('YYYY-MM-DD')}"]`)
			?.focus();
	}

	/** Grid keyboard navigation (APG date picker dialog) */
	function onGridKeydown(event: KeyboardEvent) {
		const button = (event.target as HTMLElement).closest<HTMLElement>('.day-button[data-date]');
		if (!button || event.altKey || event.ctrlKey || event.metaKey) return;

		const current = dayjs(button.dataset.date);
		const isPage = event.key === 'PageUp' || event.key === 'PageDown';
		if (event.shiftKey && !isPage) return;

		let next: dayjs.Dayjs;
		switch (event.key) {
			case 'ArrowLeft':
				next = current.subtract(1, 'day');
				break;
			case 'ArrowRight':
				next = current.add(1, 'day');
				break;
			case 'ArrowUp':
				next = current.subtract(7, 'day');
				break;
			case 'ArrowDown':
				next = current.add(7, 'day');
				break;
			case 'Home':
				next = startOfWeek(current);
				break;
			case 'End':
				next = startOfWeek(current).add(6, 'day');
				break;
			case 'PageUp':
				next = current.subtract(1, event.shiftKey ? 'year' : 'month');
				break;
			case 'PageDown':
				next = current.add(1, event.shiftKey ? 'year' : 'month');
				break;
			default:
				return;
		}

		event.preventDefault();
		void moveToDate(next);
	}

	function onContainerKeydown(event: KeyboardEvent) {
		if (!showCalendar) return;

		if (event.key === 'Escape') {
			if (event.defaultPrevented) return;
			// Keep a surrounding Dialog open: Escape only closes the calendar
			event.preventDefault();
			event.stopPropagation();
			closeCalendar(true);
			return;
		}

		if (!showYearPicker) onGridKeydown(event);
	}

	function onInputKeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
			event.preventDefault();
			void focusIntoCalendar();
		}
	}

	/** Close the calendar when focus moves to something outside the picker (Tab, Shift+Tab) */
	function onContainerFocusout(event: FocusEvent) {
		const next = event.relatedTarget as Node | null;
		if (!showCalendar || !next || containerElement?.contains(next)) return;
		closeCalendar(false);
	}

	// Year picker: show a range of years centered around the focused year
	const yearRangeSize = 12;
	let yearRangeStart = $state(Math.floor(dayjs().year() / yearRangeSize) * yearRangeSize);

	function getYearRange() {
		const years: number[] = [];
		for (let i = 0; i < yearRangeSize; i++) {
			years.push(yearRangeStart + i);
		}
		return years;
	}

	async function selectYear(year: number) {
		focusedMonth = focusedMonth.year(year);
		showYearPicker = false;
		announce(focusedMonth.format('MMMM YYYY'));
		// The year buttons are gone: hand focus to the button that opened the year view
		await tick();
		monthLabelElement?.focus();
	}

	function isYearInRange(year: number) {
		if (minDateParsed && year < minDateParsed.year()) return false;
		if (maxDateParsed && year > maxDateParsed.year()) return false;
		return true;
	}

	function incrementYearRange(delta: number) {
		yearRangeStart += delta * yearRangeSize;
		announce(`${yearRangeStart} to ${yearRangeStart + yearRangeSize - 1}`);
	}

	function toggleYearPicker() {
		if (!showYearPicker) {
			// Center the range around the focused year
			yearRangeStart = Math.floor(focusedMonth.year() / yearRangeSize) * yearRangeSize;
		}
		showYearPicker = !showYearPicker;
	}

	function onClickOutside(event: MouseEvent) {
		if (!showCalendar) return;

		const target = event.target as HTMLElement;

		if (!textboxElement?.contains(target)) {
			closeCalendar(false);
		}
	}

	function onDateTextChange(event: Event) {
		const textbox = event.target as HTMLInputElement;

		const date = dayjs(textbox.value, ['D MMMM YYYY', 'DD/MM/YYYY']);
		if (date.isValid()) {
			setDate(date, true, false);
		}
	}

	function onDateTextBlur() {
		if (selectedDate) {
			readableDate = selectedDate.format('D MMMM YYYY');
		}
	}

	function clearDate() {
		value = undefined;
		selectedDate = undefined;
		readableDate = '';
		onchange?.(undefined);
	}

	function handleDateChangeClick(event: MouseEvent, date: dayjs.Dayjs, isDisabled: boolean) {
		if (isDisabled) {
			event.stopPropagation();
			return;
		}

		setDate(date, false, false);
		// The day button is about to disappear: give focus back to the input
		closeCalendar(true);

		event.stopPropagation();
	}
</script>

<!-- Escape and the grid's arrow keys are handled here so they work from the input and the calendar -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="date-picker-container {containerClass}"
	bind:this={containerElement}
	onkeydown={onContainerKeydown}
	onfocusout={onContainerFocusout}
>
	<Textbox
		{label}
		placeholder="Enter date"
		{disabled}
		{required}
		autocomplete="off"
		{tooltipLocation}
		{tooltipContent}
		{tooltipText}
		bind:textboxElement
		value={readableDate}
		role="combobox"
		aria-haspopup="dialog"
		aria-expanded={showCalendar}
		aria-controls={showCalendar ? calendarId : undefined}
		onfocus={() => {
			if (!suppressOpen) openCalendar();
		}}
		onclick={openCalendar}
		onkeydown={onInputKeydown}
		onkeyup={onDateTextChange}
		onblur={onDateTextBlur}
		class={showRequiredRing ? '!border-required' : ''}
	>
		{#snippet right()}
			{#if readableDate && !disabled}
				<div class="clear-button">
					<ActionIcon
						variant="secondary-subtle"
						svg={iconX}
						size="0.75rem"
						ariaLabel="Clear date"
						onclick={(e: MouseEvent) => {
							clearDate();
							// The clear button disappears with the date: keep focus on the field
							focusTrigger();
							e.stopPropagation();
						}}
					/>
				</div>
			{/if}
		{/snippet}
		<div class="date-picker">
			{#if showCalendar}
				<!-- Rendered in the top layer so a scrolling Dialog body cannot clip it -->
				<div
					id={calendarId}
					class="calendar"
					role="dialog"
					aria-label="Choose date"
					bind:this={calendarElement}
					transition:fade={{ duration: 200 }}
					{@attach fromAction(
						floating,
						() => ({ anchor: () => textboxElement, placement: 'bottom-start', offset: 4 }) as const
					)}
					{@attach fromAction(clickOutside, () => onClickOutside)}
				>
					<div class="month-buttons">
						<ActionIcon
							svg={iconChevronLeft}
							size="1.5rem"
							ariaLabel={showYearPicker ? 'Previous years' : 'Previous month'}
							onclick={() => (showYearPicker ? incrementYearRange(-1) : incrementFocusedMonth(-1))}
						/>
						<button
							type="button"
							id={monthLabelId}
							class="month-label clickable"
							aria-expanded={showYearPicker}
							bind:this={monthLabelElement}
							onclick={toggleYearPicker}
						>
							{#if showYearPicker}
								{yearRangeStart} - {yearRangeStart + yearRangeSize - 1}
							{:else}
								{focusedMonth.format('MMMM YYYY')}
							{/if}
						</button>
						<ActionIcon
							svg={iconChevronRight}
							size="1.5rem"
							ariaLabel={showYearPicker ? 'Next years' : 'Next month'}
							onclick={() => (showYearPicker ? incrementYearRange(1) : incrementFocusedMonth(1))}
						/>
					</div>

					{#if showYearPicker}
						<div class="year-grid">
							{#each getYearRange() as year}
								<button
									type="button"
									class={[
										'year-button',
										{
											selected: focusedMonth.year() === year,
											'current-year': todayDate.year() === year,
											disabled: !isYearInRange(year)
										}
									]}
									disabled={!isYearInRange(year)}
									aria-pressed={focusedMonth.year() === year}
									onclick={() => selectYear(year)}
								>
									{year}
								</button>
							{/each}
						</div>
					{:else}
						<div role="grid" aria-labelledby={monthLabelId}>
							<div class="days-header-bar" role="row">
								{#each days as day}
									<div class="day-label" role="columnheader">
										<span class="sr-only">{day.long}</span>
										<span class="day-short" aria-hidden="true">{day.short}</span>
									</div>
								{/each}
							</div>
							<div class="days-grid">
								{#each weeks as week, w (w)}
									<div class="days-row" role="row">
										{#each week as day, i (i)}
											<div class="day-cell" role="gridcell">
												<button
													type="button"
													class="day-button {buildDayClasses(day)}"
													disabled={day.isDisabled}
													tabindex={tabDate && day.date.isSame(tabDate, 'date') ? 0 : -1}
													data-date={day.date.format('YYYY-MM-DD')}
													aria-label={day.date.format('dddd D MMMM YYYY')}
													aria-pressed={day.isSelected}
													aria-current={day.date.isSame(todayDate, 'date') ? 'date' : undefined}
													onclick={(e) => handleDateChangeClick(e, day.date, day.isDisabled)}
												>
													{day.text}
												</button>
											</div>
										{/each}
									</div>
								{/each}
							</div>
						</div>
					{/if}
				</div>
			{/if}
		</div>
	</Textbox>
</div>

<style>
	.date-picker {
		position: relative;
	}

	.clear-button {
		position: absolute;
		right: 0.5rem;
		top: 50%;
		transform: translateY(-50%);
		line-height: 0;
	}

	/* Position and top-layer promotion come from the floating attachment */
	.calendar {
		width: 18rem;
		text-align: center;
		z-index: 10;
		user-select: none;
		background-color: var(--paper-body-bg);
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		box-shadow: 0 0.5rem 1rem rgba(0, 0, 0, 0.15);
		padding: 0.5rem;
	}

	.month-buttons {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 0.5rem;
	}

	.month-label {
		font-weight: 600;
		color: var(--text-color);
		font-size: 1.125rem;
		background: none;
		border: none;
		cursor: default;
	}

	.month-label.clickable {
		cursor: pointer;
		padding: 0.25rem 0.5rem;
		border-radius: var(--ui-radius-sm);
		transition: background-color 0.15s ease;
	}

	.month-label.clickable:hover {
		background-color: rgba(var(--ui-primary-rgbc), 0.1);
	}

	.year-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
		margin-top: 0.5rem;
		padding: 0.5rem;
	}

	.year-button {
		color: var(--text-color);
		padding: 0.75rem 0.5rem;
		border-radius: var(--ui-radius-sm);
		border: none;
		background: transparent;
		cursor: pointer;
		font-size: 0.875rem;
		transition: all 0.15s ease;
	}

	.year-button:hover:not(.disabled) {
		background-color: rgba(var(--ui-primary-rgbc), 0.1);
		color: var(--ui-primary-text-color);
	}

	.year-button.current-year {
		background-color: rgba(var(--ui-primary-rgbc), 0.15);
		color: var(--ui-primary-text-color);
		font-weight: 600;
	}

	.year-button.selected {
		background-color: var(--ui-primary);
		color: var(--ui-primary-contrast-color);
		font-weight: 600;
	}

	.year-button.disabled {
		color: rgb(163 163 163) !important;
		background-color: transparent !important;
		cursor: not-allowed !important;
		opacity: 0.5;
	}

	.days-header-bar {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		margin-top: 0.5rem;
		background-color: #f8f9fa;
		border-radius: var(--ui-radius-sm);
		border: 1px solid var(--border-color);
	}

	.day-label {
		color: #6b7280;
		padding: 0.5rem;
		font-size: 0.75rem;
		font-weight: 600;
		text-align: center;
	}

	/* Only the visible abbreviation is upper-cased; the hidden full name is read as written */
	.day-short {
		text-transform: uppercase;
	}

	.days-grid {
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
		margin-top: 0.5rem;
	}

	.days-row {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 0.125rem;
	}

	.day-cell {
		display: flex;
		justify-content: center;
	}

	.day-button {
		color: var(--text-color);
		width: 2.25rem;
		height: 2.25rem;
		border-radius: var(--ui-radius-sm);
		border: none;
		background: transparent;
		cursor: pointer;
		font-size: 0.875rem;
		transition: all 0.15s ease;
		justify-self: center;
	}

	.day-button:hover {
		background-color: rgba(var(--ui-primary-rgbc), 0.1);
		color: var(--ui-primary-text-color);
	}

	.day-button:focus-visible,
	.year-button:focus-visible,
	.month-label:focus-visible {
		outline: 0.125rem solid var(--ui-focus-color);
		outline-offset: 1px;
	}

	.today {
		background-color: rgba(var(--ui-primary-rgbc), 0.15);
		color: var(--ui-primary-text-color);
		font-weight: 600;
	}

	.selected {
		background-color: var(--ui-primary);
		color: var(--ui-primary-contrast-color);
		font-weight: 600;
	}

	.text-red {
		color: rgb(248 113 113);
	}

	.text-grey {
		color: rgb(163 163 163);
	}

	.disabled {
		color: rgb(163 163 163) !important;
		background-color: transparent !important;
		cursor: not-allowed !important;
		opacity: 0.5;
	}

	.disabled:hover {
		background-color: transparent !important;
		color: rgb(163 163 163) !important;
	}

	:global(.dark) {
		.days-header-bar {
			background-color: #252529;
		}

		.day-label {
			color: #d1d5db;
		}

		.day-button:hover {
			background-color: rgba(var(--ui-accent-rgbc), 0.1);
			color: var(--ui-accent);
		}

		.today {
			background-color: rgba(var(--ui-accent-rgbc), 0.15);
			color: var(--ui-accent);
		}

		.selected {
			background-color: var(--ui-accent);
			color: var(--ui-accent-contrast-color);
		}

		.text-grey {
			color: #6b7280;
		}

		.disabled {
			color: #6b7280 !important;
			background-color: transparent !important;
			cursor: not-allowed !important;
			opacity: 0.5;
		}

		.disabled:hover {
			background-color: transparent !important;
			color: #6b7280 !important;
		}

		.month-label.clickable:hover {
			background-color: rgba(var(--ui-accent-rgbc), 0.1);
		}

		.year-button:hover:not(.disabled) {
			background-color: rgba(var(--ui-accent-rgbc), 0.1);
			color: var(--ui-accent);
		}

		.year-button.current-year {
			background-color: rgba(var(--ui-accent-rgbc), 0.15);
			color: var(--ui-accent);
		}

		.year-button.selected {
			background-color: var(--ui-accent);
			color: var(--ui-accent-contrast-color);
		}

		.year-button.disabled {
			color: #6b7280 !important;
		}
	}
</style>
