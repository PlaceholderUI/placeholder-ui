<script module lang="ts">
	export interface DateTimePickerProps {
		/** Label text displayed above the picker */
		label?: string;
		/** Disable the date/time picker */
		disabled?: boolean;
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/** CSS classes for the container element */
		containerClass?: string;
		/** Selected date/time value in ISO format (bindable) */
		value?: string | undefined;
		/** Minimum selectable date/time in ISO format */
		minDate?: string | undefined;
		/** Maximum selectable date/time in ISO format */
		maxDate?: string | undefined;
		/** Callback when selected date/time changes */
		onchange?: (date: string | undefined) => void;
	}
</script>

<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import Textbox from './Textbox.svelte';
	import { fade } from 'svelte/transition';
	import dayjs from '#lib/util/dayjs.js';
	import { clickOutside } from '#lib/util/ClickOutside.js';
	import { floating } from '#lib/util/Floating.js';
	import ActionIcon from '#lib/ui/ActionIcon.svelte';
	import { iconChevronLeft, iconChevronRight, iconX } from '#lib/icon/index.js';
	import TimePicker from './TimePicker.svelte';
	import { tick } from 'svelte';
	import { announce } from '#lib/util/Announce.js';

	let {
		label,
		disabled,
		required,
		containerClass,
		value = $bindable(undefined),
		minDate,
		maxDate,
		onchange
	}: DateTimePickerProps = $props();

	const uid = $props.id();
	const calendarId = `${uid}-calendar`;
	const monthLabelId = `${uid}-month`;

	const days = [
		{ short: 'Mo', full: 'Monday' },
		{ short: 'Tu', full: 'Tuesday' },
		{ short: 'We', full: 'Wednesday' },
		{ short: 'Th', full: 'Thursday' },
		{ short: 'Fr', full: 'Friday' },
		{ short: 'Sa', full: 'Saturday' },
		{ short: 'Su', full: 'Sunday' }
	];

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
	let selectedTime: string | undefined = $state(undefined);

	$effect(() => {
		if (value) {
			const date = dayjs(value);
			// Extract time if present BEFORE calling setDate
			if (date.isValid() && value.includes('T')) {
				selectedTime = date.format('HH:mm:ss');
			}
			setDate(date, false, true);
		} else {
			selectedTime = undefined;
			setDate(undefined, false, true);
		}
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

		// Combine date and time
		let dateString = newDate.format('YYYY-MM-DD');
		let timeString = selectedTime || '00:00:00';
		value = `${dateString}T${timeString}`;
		value = dayjs(value).format('YYYY-MM-DDTHH:mm:ssZ');
		onchange?.(value);

		if (!fromTextbox) readableDate = dayjs(value).format('D MMMM YYYY - h:mma');
	}

	function incrementFocusedMonth(value: number) {
		focusedMonth = focusedMonth.add(value, 'month');
	}

	// -----------------------------
	// Control code

	let textboxElement: HTMLElement | undefined = $state(undefined);
	let readableDate: string = $state('');
	let showCalendar = $state(false);
	let showYearPicker = $state(false);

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
		const hadFocus = !!calendarElement?.contains(document.activeElement);
		focusedMonth = focusedMonth.year(year);
		showYearPicker = false;
		// The year button that had focus is gone; keep focus on the month label that reopens the list
		if (hadFocus) {
			await tick();
			monthLabelElement?.focus();
		}
	}

	function isYearInRange(year: number) {
		if (minDateParsed && year < minDateParsed.year()) return false;
		if (maxDateParsed && year > maxDateParsed.year()) return false;
		return true;
	}

	function incrementYearRange(delta: number) {
		yearRangeStart += delta * yearRangeSize;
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
			showCalendar = false;
		}
	}

	// -----------------------------
	// Keyboard and focus handling

	let containerElement: HTMLElement | undefined = $state(undefined);
	let calendarElement: HTMLElement | undefined = $state(undefined);
	let gridElement: HTMLElement | undefined = $state(undefined);
	let monthLabelElement: HTMLButtonElement | undefined = $state(undefined);

	/** Day the keyboard last moved to in the grid; it keeps the tab stop while in the visible month */
	let keyboardDate: dayjs.Dayjs | undefined = $state(undefined);
	/** Set while focus is moved back to the input, so that focus does not reopen the calendar */
	let suppressOpen = false;

	const dateKey = (date: dayjs.Dayjs) => date.format('YYYY-MM-DD');

	/** The one day button in the Tab order: keyboard position, else selected, else today, else first enabled day */
	const tabbableKey = $derived.by(() => {
		const inMonth = (date: dayjs.Dayjs | undefined) =>
			date !== undefined && date.isSame(focusedMonth, 'month') && isDateInRange(date);
		if (inMonth(keyboardDate)) return dateKey(keyboardDate!);
		if (inMonth(selectedDate)) return dateKey(selectedDate!);
		if (inMonth(todayDate)) return dateKey(todayDate);
		for (let day = 1; day <= focusedMonth.daysInMonth(); day++) {
			const date = focusedMonth.date(day);
			if (isDateInRange(date)) return dateKey(date);
		}
		return undefined;
	});

	const weeks = $derived.by(() => {
		const all = calculateDays(selectedDate, focusedMonth);
		const rows: DisplayedDate[][] = [];
		for (let i = 0; i < all.length; i += 7) rows.push(all.slice(i, i + 7));
		return rows;
	});

	function openCalendar() {
		if (disabled || showCalendar) return;
		keyboardDate = undefined;
		showCalendar = true;
	}

	function focusInput() {
		suppressOpen = true;
		try {
			textboxElement?.focus();
		} finally {
			suppressOpen = false;
		}
	}

	function closeCalendar(returnFocus: boolean) {
		showCalendar = false;
		if (returnFocus) focusInput();
	}

	async function focusCalendar() {
		await tick();
		calendarElement
			?.querySelector<HTMLElement>('.day-button[tabindex="0"], .year-button:not(:disabled)')
			?.focus();
	}

	function onInputKeydown(event: KeyboardEvent) {
		// Down Arrow opens the calendar and moves into it, as in the APG date picker combobox
		if (event.key !== 'ArrowDown' || event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		openCalendar();
		if (showCalendar) focusCalendar();
	}

	function onContainerKeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !showCalendar || event.defaultPrevented) return;
		event.preventDefault();
		// Keep a surrounding Dialog open: Escape only closes the calendar
		event.stopPropagation();
		closeCalendar(!!containerElement?.contains(document.activeElement));
	}

	function onContainerFocusout(event: FocusEvent) {
		// relatedTarget is null when focus goes nowhere (e.g. a click on a non-focusable part of the
		// calendar, or a Safari button click); mouse dismissal is left to clickOutside
		const next = event.relatedTarget as Node | null;
		if (!showCalendar || !next) return;
		if (!containerElement?.contains(next)) showCalendar = false;
	}

	function clampToRange(date: dayjs.Dayjs) {
		if (minDateParsed && date.isBefore(minDateParsed)) return minDateParsed;
		if (maxDateParsed && date.isAfter(maxDateParsed)) return maxDateParsed;
		return date;
	}

	let skipMonthAnnouncement = false;

	async function moveFocusTo(date: dayjs.Dayjs) {
		keyboardDate = date;
		if (!date.isSame(focusedMonth, 'month')) {
			// The day's own label already says the new month and year
			skipMonthAnnouncement = true;
			focusedMonth = date.startOf('month');
		}
		await tick();
		gridElement?.querySelector<HTMLElement>(`[data-date="${dateKey(date)}"]`)?.focus();
	}

	function onGridKeydown(event: KeyboardEvent) {
		if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
		const key = (event.target as HTMLElement).closest<HTMLElement>('[data-date]')?.dataset.date;
		if (!key) return;
		const current = dayjs(key);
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
		// Days outside minDate/maxDate are disabled and cannot take focus, so stop at the limit
		next = clampToRange(next);
		if (!next.isSame(current, 'date')) moveFocusTo(next);
	}

	// Announce the visible month (or year range) when it changes while the calendar is open
	const headingText = $derived(
		showYearPicker
			? `${yearRangeStart} - ${yearRangeStart + yearRangeSize - 1}`
			: focusedMonth.format('MMMM YYYY')
	);
	let lastHeading: { text: string; years: boolean } | undefined;
	$effect(() => {
		const heading = showCalendar ? { text: headingText, years: showYearPicker } : undefined;
		const skip = skipMonthAnnouncement;
		skipMonthAnnouncement = false;
		if (
			heading &&
			lastHeading &&
			heading.years === lastHeading.years &&
			heading.text !== lastHeading.text &&
			!skip
		) {
			announce(heading.text);
		}
		lastHeading = heading;
	});

	function onDateTextChange(event: Event) {
		const textbox = event.target as HTMLInputElement;

		const date = dayjs(textbox.value, ['D MMMM YYYY', 'DD/MM/YYYY']);
		if (date.isValid()) {
			setDate(date, true, false);
		}
	}

	function clearDate() {
		value = undefined;
		selectedDate = undefined;
		selectedTime = undefined;
		readableDate = '';
		onchange?.(undefined);
	}

	function handleDateChangeClick(event: MouseEvent, date: dayjs.Dayjs, isDisabled: boolean) {
		if (isDisabled) {
			event.stopPropagation();
			return;
		}

		// The pressed day button is about to be removed; send focus back to the input
		const hadFocus = !!calendarElement?.contains(document.activeElement);
		setDate(date, false, false);
		closeCalendar(hadFocus);

		event.stopPropagation();
	}
</script>

<!-- Escape and focus leaving the picker are handled once for the input, clear button and calendar -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="date-picker-container {containerClass}"
	bind:this={containerElement}
	onkeydown={onContainerKeydown}
	onfocusout={onContainerFocusout}
>
	<Textbox
		{label}
		placeholder="Select date and time"
		{disabled}
		{required}
		autocomplete="off"
		bind:textboxElement
		value={readableDate}
		aria-haspopup="dialog"
		aria-expanded={showCalendar}
		aria-controls={showCalendar ? calendarId : undefined}
		onfocus={() => {
			if (!suppressOpen) openCalendar();
		}}
		onclick={openCalendar}
		onkeydown={onInputKeydown}
		onkeyup={onDateTextChange}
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
							// The button disappears once cleared; keep keyboard focus on the field
							const hadFocus = (e.currentTarget as HTMLElement).contains(document.activeElement);
							clearDate();
							e.stopPropagation();
							if (hadFocus) focusInput();
						}}
					/>
				</div>
			{/if}
		{/snippet}
		<div class="date-picker">
			{#if showCalendar}
				<!-- Rendered in the top layer so a scrolling Dialog body cannot clip it -->
				<div
					class="calendar"
					id={calendarId}
					role="dialog"
					aria-label="Choose date and time"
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
							class="month-label clickable"
							id={monthLabelId}
							aria-expanded={showYearPicker}
							bind:this={monthLabelElement}
							onclick={toggleYearPicker}
						>
							{headingText}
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
						<!-- Arrow keys move between days; each day button handles its own click -->
						<!-- svelte-ignore a11y_interactive_supports_focus -->
						<div
							class="days-table"
							role="grid"
							aria-labelledby={monthLabelId}
							bind:this={gridElement}
							onkeydown={onGridKeydown}
						>
							<div class="days-header-bar" role="row">
								{#each days as day}
									<div class="day-label" role="columnheader">
										<span aria-hidden="true">{day.short}</span>
										<span class="sr-only">{day.full}</span>
									</div>
								{/each}
							</div>
							<div class="days-grid" role="rowgroup">
								{#each weeks as week, w (w)}
									<div class="days-row" role="row">
										{#each week as day (dateKey(day.date))}
											<div class="day-cell" role="gridcell">
												<button
													type="button"
													class="day-button {buildDayClasses(day)}"
													data-date={dateKey(day.date)}
													tabindex={dateKey(day.date) === tabbableKey ? 0 : -1}
													aria-label={day.date.format('dddd D MMMM YYYY')}
													aria-pressed={day.isSelected}
													aria-current={day.date.isSame(todayDate, 'date') ? 'date' : undefined}
													disabled={day.isDisabled}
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

					<TimePicker
						bind:value={selectedTime}
						{minDate}
						{maxDate}
						selectedDate={selectedDate?.format('YYYY-MM-DD')}
						onchange={(t) => {
							selectedTime = t!;
							if (selectedDate) {
								let dateString = selectedDate.format('YYYY-MM-DD');
								let timeString = selectedTime || '00:00:00';
								value = `${dateString}T${timeString}`;
								value = dayjs(value).format('YYYY-MM-DDTHH:mm:ssZ');
								onchange?.(value);
								readableDate = dayjs(value).format('D MMMM YYYY - h:mma');
							}
						}}
					/>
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
		text-transform: uppercase;
		text-align: center;
	}

	/* Only the visible abbreviation is upper-cased; the hidden full name is read as written */
	.day-label .sr-only {
		text-transform: none;
	}

	.days-grid {
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
		margin-top: 0.5rem;
	}

	/* Each week is a row of seven columns, matching the header row */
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
