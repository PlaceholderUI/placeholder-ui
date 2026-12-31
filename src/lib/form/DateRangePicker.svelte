<script module lang="ts">
	export interface DateRangePickerProps {
		/** Label text displayed above the input */
		label?: string;
		/** Disable the date range picker */
		disabled?: boolean;
		/** Mark field as required (shows asterisk) */
		required?: boolean;
		/** CSS classes for the container element */
		containerClass?: string;
		/** Selected start date in ISO format (bindable) */
		startDate?: string | undefined;
		/** Selected end date in ISO format (bindable) */
		endDate?: string | undefined;
		/** Minimum selectable date in ISO format */
		minDate?: string | undefined;
		/** Maximum selectable date in ISO format */
		maxDate?: string | undefined;
		/** Callback when selected range changes */
		onchange?: (startDate: string | undefined, endDate: string | undefined) => void;
	}
</script>

<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { tick } from 'svelte';
	import FormGroup from './FormGroup.svelte';
	import { fade } from 'svelte/transition';
	import dayjs from '#lib/util/dayjs.js';
	import { clickOutside } from '#lib/util/ClickOutside.js';
	import { floating } from '#lib/util/Floating.js';
	import { announce } from '#lib/util/Announce.js';
	import ActionIcon from '#lib/ui/ActionIcon.svelte';
	import { iconChevronLeft, iconChevronRight, iconX } from '#lib/icon/index.js';

	let {
		label = '',
		disabled = false,
		required = false,
		containerClass = '',
		startDate = $bindable(undefined),
		endDate = $bindable(undefined),
		minDate,
		maxDate,
		onchange
	}: DateRangePickerProps = $props();

	// The trigger button is the control FormGroup labels: its label is `{uid}-label`
	const uid = $props.id();
	const valueId = `${uid}-value`;
	const calendarId = `${uid}-calendar`;
	const monthLabelId = `${uid}-month`;

	const days = [
		{ short: 'Mo', long: 'Monday' },
		{ short: 'Tu', long: 'Tuesday' },
		{ short: 'We', long: 'Wednesday' },
		{ short: 'Th', long: 'Thursday' },
		{ short: 'Fr', long: 'Friday' },
		{ short: 'Sa', long: 'Saturday' },
		{ short: 'Su', long: 'Sunday' }
	];

	const minDateParsed = $derived(minDate ? dayjs(minDate).startOf('date') : undefined);
	const maxDateParsed = $derived(maxDate ? dayjs(maxDate).startOf('date') : undefined);

	const todayDate = dayjs().startOf('date');

	let selectedStart: dayjs.Dayjs | undefined = $state(undefined);
	let selectedEnd: dayjs.Dayjs | undefined = $state(undefined);
	let selectingEnd = $state(false);
	let hoverDate: dayjs.Dayjs | undefined = $state(undefined);

	$effect(() => {
		const newStart = startDate ? dayjs(startDate).startOf('date') : undefined;
		const newEnd = endDate ? dayjs(endDate).startOf('date') : undefined;
		selectedStart = newStart;
		selectedEnd = newEnd;
		if (newStart) focusedMonth = newStart.startOf('month');
	});

	// svelte-ignore state_referenced_locally
	let focusedMonth = $state((selectedStart ?? todayDate).startOf('month'));
	let showCalendar = $state(false);
	let showYearPicker = $state(false);
	let triggerElement: HTMLButtonElement | undefined = $state(undefined);
	let containerElement: HTMLElement | undefined = $state(undefined);
	let calendarElement: HTMLElement | undefined = $state(undefined);
	let monthLabelElement: HTMLButtonElement | undefined = $state(undefined);
	let gridElement: HTMLElement | undefined = $state(undefined);
	/** The day the keyboard last moved to; drives the grid's single tab stop */
	let activeDate: dayjs.Dayjs | undefined = $state(undefined);

	const yearRangeSize = 12;
	let yearRangeStart = $state(Math.floor(dayjs().year() / yearRangeSize) * yearRangeSize);

	// Effective range (confirmed + hover preview)
	const effectiveStart = $derived.by(() => {
		if (selectingEnd && hoverDate && selectedStart) {
			return hoverDate.isBefore(selectedStart) ? hoverDate : selectedStart;
		}
		return selectedStart;
	});

	const effectiveEnd = $derived.by(() => {
		if (selectingEnd && hoverDate && selectedStart) {
			return hoverDate.isBefore(selectedStart) ? selectedStart : hoverDate;
		}
		return selectedEnd;
	});

	const displayText = $derived.by(() => {
		const startStr = selectedStart ? selectedStart.format('D MMM YYYY') : '';
		const endStr = selectedEnd ? selectedEnd.format('D MMM YYYY') : '';
		if (startStr && endStr) return `${startStr} – ${endStr}`;
		if (startStr && selectingEnd) return `${startStr} – ...`;
		if (startStr) return `${startStr} – ...`;
		return '';
	});

	function startOfWeek(date: dayjs.Dayjs) {
		return date.day(date.day() === 0 ? -6 : 1);
	}

	function endOfWeek(date: dayjs.Dayjs) {
		return date.day(date.day() === 6 ? 8 : 7);
	}

	function getFullWeekCount(month: dayjs.Dayjs) {
		const start = startOfWeek(month.date(1));
		const end = endOfWeek(month.date(month.daysInMonth()));
		return Math.ceil(end.diff(start, 'day', true) / 7) * 7;
	}

	function isDateInRange(date: dayjs.Dayjs) {
		if (minDateParsed && date.isBefore(minDateParsed)) return false;
		if (maxDateParsed && date.isAfter(maxDateParsed)) return false;
		return true;
	}

	type DisplayedDate = {
		date: dayjs.Dayjs;
		/** `YYYY-MM-DD`, used to find the day's button for keyboard focus */
		iso: string;
		text: string;
		/** Full date plus its place in the confirmed range, for screen readers */
		ariaLabel: string;
		color: 'normal' | 'red' | 'grey' | 'disabled';
		isRangeStart: boolean;
		isRangeEnd: boolean;
		isInRange: boolean;
		isDisabled: boolean;
		/** Start or end of the confirmed selection (not the hover preview) */
		isSelected: boolean;
		isToday: boolean;
	};

	/** Screen reader text for a day: the hover preview is ignored, only the confirmed range */
	function describeDay(date: dayjs.Dayjs) {
		const name = date.format('dddd D MMMM YYYY');
		const isStart = selectedStart !== undefined && date.isSame(selectedStart, 'date');
		const isEnd = selectedEnd !== undefined && date.isSame(selectedEnd, 'date');
		if (isStart && isEnd) return { label: `${name}, start and end of range`, selected: true };
		if (isStart) return { label: `${name}, start of range`, selected: true };
		if (isEnd) return { label: `${name}, end of range`, selected: true };
		if (
			selectedStart &&
			selectedEnd &&
			date.isAfter(selectedStart, 'date') &&
			date.isBefore(selectedEnd, 'date')
		) {
			return { label: `${name}, in range`, selected: false };
		}
		return { label: name, selected: false };
	}

	function calculateDays(
		effStart: dayjs.Dayjs | undefined,
		effEnd: dayjs.Dayjs | undefined,
		month: dayjs.Dayjs
	): DisplayedDate[] {
		const length = getFullWeekCount(month);
		const displayedDates: DisplayedDate[] = [];
		const startDate = startOfWeek(month);

		for (let i = 0; i < length; i++) {
			const date = startDate.add(i, 'day');

			let color: DisplayedDate['color'];
			let isDisabled = false;

			if (!isDateInRange(date)) {
				color = 'disabled';
				isDisabled = true;
			} else if (!date.isSame(month, 'month')) {
				color = 'grey';
			} else if (date.day() === 0 || date.day() === 6) {
				color = 'red';
			} else {
				color = 'normal';
			}

			const isRangeStart = effStart !== undefined && date.isSame(effStart, 'date');
			const isRangeEnd = effEnd !== undefined && date.isSame(effEnd, 'date');

			let isInRange = false;
			if (effStart && effEnd) {
				isInRange =
					(date.isAfter(effStart, 'date') || date.isSame(effStart, 'date')) &&
					(date.isBefore(effEnd, 'date') || date.isSame(effEnd, 'date'));
			} else if (effStart) {
				isInRange = date.isSame(effStart, 'date');
			}

			const description = describeDay(date);

			displayedDates.push({
				date,
				iso: date.format('YYYY-MM-DD'),
				text: date.date().toString(),
				ariaLabel: description.label,
				color,
				isRangeStart,
				isRangeEnd,
				isInRange,
				isDisabled,
				isSelected: description.selected,
				isToday: date.isSame(todayDate, 'date')
			});
		}

		return displayedDates;
	}

	/** The displayed days split into weeks, one grid row each */
	const weeks = $derived.by(() => {
		const all = calculateDays(effectiveStart, effectiveEnd, focusedMonth);
		const rows: DisplayedDate[][] = [];
		for (let i = 0; i < all.length; i += 7) rows.push(all.slice(i, i + 7));
		return rows;
	});

	/**
	 * The one day in the grid reachable with Tab: the day the keyboard last moved to, else the
	 * selection, else today, else the first enabled day, all within the visible month.
	 */
	const tabbableDate = $derived.by(() => {
		const month = focusedMonth;
		const usable = (d: dayjs.Dayjs | undefined): d is dayjs.Dayjs =>
			d !== undefined && d.isSame(month, 'month') && isDateInRange(d);
		if (usable(activeDate)) return activeDate;
		if (usable(selectedStart)) return selectedStart;
		if (usable(selectedEnd)) return selectedEnd;
		if (usable(todayDate)) return todayDate;
		for (let i = 0; i < month.daysInMonth(); i++) {
			const d = month.add(i, 'day');
			if (isDateInRange(d)) return d;
		}
		return undefined;
	});

	function buildCellClasses(d: DisplayedDate) {
		const cls: string[] = ['day-cell'];
		if (d.isInRange) cls.push('in-range');
		if (d.isRangeStart) cls.push('range-start');
		if (d.isRangeEnd) cls.push('range-end');
		if (d.isRangeStart && d.isRangeEnd) cls.push('single-day');
		return cls.join(' ');
	}

	function buildButtonClasses(d: DisplayedDate) {
		const cls: string[] = ['day-button'];
		if (d.isDisabled) {
			cls.push('disabled');
		} else if (d.color === 'red') {
			cls.push('text-red');
		} else if (d.color === 'grey') {
			cls.push('text-grey');
		}
		if (d.isRangeStart || d.isRangeEnd) {
			cls.push('selected');
		} else if (d.isToday && !d.isDisabled) {
			cls.push('today');
		}
		return cls.join(' ');
	}

	function handleDayClick(d: DisplayedDate, event: MouseEvent) {
		if (d.isDisabled) {
			event.stopPropagation();
			return;
		}
		event.stopPropagation();

		if (!selectingEnd) {
			// First click: pick start, reset end
			selectedStart = d.date;
			selectedEnd = undefined;
			startDate = d.date.format('YYYY-MM-DD');
			endDate = undefined;
			selectingEnd = true;
			hoverDate = undefined;
			// The month may follow the new start, which reuses the day buttons for other dates
			focusDate(d.date);
		} else {
			// Second click: pick end (swap if needed)
			let s = selectedStart!;
			let e = d.date;
			if (e.isBefore(s)) [s, e] = [e, s];

			selectedStart = s;
			selectedEnd = e;
			startDate = s.format('YYYY-MM-DD');
			endDate = e.format('YYYY-MM-DD');
			selectingEnd = false;
			hoverDate = undefined;
			onchange?.(startDate, endDate);
			showCalendar = false;
			// The focused day button is going away with the calendar
			triggerElement?.focus();
		}
	}

	function clearRange(event: MouseEvent) {
		event.stopPropagation();
		selectedStart = undefined;
		selectedEnd = undefined;
		startDate = undefined;
		endDate = undefined;
		selectingEnd = false;
		hoverDate = undefined;
		onchange?.(undefined, undefined);
		// The clear button disappears with the value; keep focus in the field
		triggerElement?.focus();
	}

	function incrementFocusedMonth(delta: number) {
		focusedMonth = focusedMonth.add(delta, 'month');
		announce(focusedMonth.format('MMMM YYYY'));
	}

	/** Move the grid's tab stop and focus to `date`, switching month when needed */
	async function focusDate(date: dayjs.Dayjs) {
		activeDate = date;
		if (!date.isSame(focusedMonth, 'month')) focusedMonth = date.startOf('month');
		await tick();
		gridElement?.querySelector<HTMLElement>(`[data-date="${date.format('YYYY-MM-DD')}"]`)?.focus();
	}

	function handleGridKeydown(event: KeyboardEvent) {
		if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
		const isPageKey = event.key === 'PageUp' || event.key === 'PageDown';
		if (event.shiftKey && !isPageKey) return;

		const focusedIso = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-date]')
			?.dataset.date;
		const current = focusedIso ? dayjs(focusedIso).startOf('date') : tabbableDate;
		if (!current) return;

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

		// Disabled days cannot take focus, so stop at the allowed window's edges
		if (minDateParsed && next.isBefore(minDateParsed)) next = minDateParsed;
		if (maxDateParsed && next.isAfter(maxDateParsed)) next = maxDateParsed;
		focusDate(next);
	}

	function handleDayFocus(d: DisplayedDate) {
		activeDate = d.date;
		// Keyboard users get the same range preview as hovering with a mouse
		if (selectingEnd && !d.isDisabled) hoverDate = d.date;
	}

	function handleGridFocusOut(event: FocusEvent) {
		const next = event.relatedTarget as Node | null;
		if (selectingEnd && next && !gridElement?.contains(next)) hoverDate = undefined;
	}

	async function openCalendar() {
		if (disabled || showCalendar) return;
		activeDate = undefined;
		showCalendar = true;
		await tick();
		// Move focus into the calendar: the tabbable day, or the year picker's toggle
		if (showYearPicker) {
			monthLabelElement?.focus();
			return;
		}
		const target = tabbableDate
			? gridElement?.querySelector<HTMLElement>(
					`[data-date="${tabbableDate.format('YYYY-MM-DD')}"]`
				)
			: undefined;
		(target ?? calendarElement)?.focus();
	}

	function closeCalendar(returnFocus = false) {
		if (!showCalendar) return;
		showCalendar = false;
		if (selectingEnd) {
			// Cancel incomplete selection
			selectingEnd = false;
			selectedStart = startDate ? dayjs(startDate).startOf('date') : undefined;
			hoverDate = undefined;
		}
		if (returnFocus) triggerElement?.focus();
	}

	function toggleCalendar() {
		if (showCalendar) closeCalendar();
		else openCalendar();
	}

	function onClickOutside(event: MouseEvent) {
		if (!showCalendar) return;
		const target = event.target as HTMLElement;
		if (!containerElement?.contains(target)) closeCalendar();
	}

	function handleContainerKeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !showCalendar || event.defaultPrevented) return;
		// Keep an enclosing Dialog open: Escape only closes the calendar
		event.preventDefault();
		event.stopPropagation();
		closeCalendar(true);
	}

	function handleContainerFocusOut(event: FocusEvent) {
		if (!showCalendar) return;
		// relatedTarget is null when focus is lost to a removed element or a click on nothing
		// focusable; clickOutside handles real outside clicks
		const next = event.relatedTarget as Node | null;
		if (next && !containerElement?.contains(next)) closeCalendar();
	}

	function getYearRange() {
		const years: number[] = [];
		for (let i = 0; i < yearRangeSize; i++) years.push(yearRangeStart + i);
		return years;
	}

	async function selectYear(year: number) {
		focusedMonth = focusedMonth.year(year);
		showYearPicker = false;
		// The year buttons are gone; the toggle now names the new month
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
		announce(`${yearRangeStart} – ${yearRangeStart + yearRangeSize - 1}`);
	}

	function toggleYearPicker() {
		if (!showYearPicker) {
			yearRangeStart = Math.floor(focusedMonth.year() / yearRangeSize) * yearRangeSize;
		}
		showYearPicker = !showYearPicker;
	}
</script>

<!-- Escape and focus leaving the picker are handled for the trigger, clear button and calendar
     together; the keys themselves are handled by those focusable controls -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="drp-container {containerClass}"
	bind:this={containerElement}
	onkeydown={handleContainerKeydown}
	onfocusout={handleContainerFocusOut}
>
	<FormGroup {label} {required} id={uid}>
		<div class="drp-field">
			<button
				type="button"
				id={uid}
				class={['drp-input-wrap', { 'drp-disabled': disabled, 'drp-open': showCalendar }]}
				{disabled}
				aria-haspopup="dialog"
				aria-expanded={showCalendar}
				aria-controls={showCalendar ? calendarId : undefined}
				aria-labelledby={label ? `${uid}-label ${valueId}` : undefined}
				bind:this={triggerElement}
				onclick={toggleCalendar}
			>
				<span class={['drp-display-text', { 'drp-placeholder': !displayText }]} id={valueId}>
					{displayText || 'Select date range'}
				</span>
			</button>

			{#if displayText && !disabled}
				<div class="drp-clear">
					<ActionIcon
						variant="secondary-subtle"
						svg={iconX}
						size="0.75rem"
						ariaLabel="Clear date range"
						onclick={clearRange}
					/>
				</div>
			{/if}
		</div>

		{#if showCalendar}
			<!-- Rendered in the top layer so a scrolling Dialog body cannot clip it -->
			<div
				class="calendar"
				id={calendarId}
				role="dialog"
				aria-label="Choose date range"
				tabindex="-1"
				bind:this={calendarElement}
				transition:fade={{ duration: 150 }}
				{@attach fromAction(
					floating,
					() => ({ anchor: () => triggerElement, placement: 'bottom-start', offset: 4 }) as const
				)}
				{@attach fromAction(clickOutside, () => onClickOutside)}
			>
				<!-- Month navigation (one set of buttons, so focus survives the year picker toggle) -->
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
						{#if showYearPicker}
							{yearRangeStart} – {yearRangeStart + yearRangeSize - 1}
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

				<!-- Always present so the hint is announced when it appears -->
				<div role="status">
					{#if selectingEnd}
						<div class="selecting-hint">Select end date</div>
					{/if}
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
					<!-- Focus sits on the day buttons inside (roving tabindex), never on the grid -->
					<!-- svelte-ignore a11y_interactive_supports_focus -->
					<div
						class="days-table"
						role="grid"
						aria-labelledby={monthLabelId}
						bind:this={gridElement}
						onkeydown={handleGridKeydown}
						onfocusout={handleGridFocusOut}
					>
						<div class="days-header-bar" role="row">
							{#each days as day}
								<div class="day-label" role="columnheader" aria-label={day.long}>{day.short}</div>
							{/each}
						</div>

						<!-- Mouse-only hover preview; keyboard focus previews the same way -->
						<div
							class="days-grid"
							role="rowgroup"
							onmouseleave={() => {
								if (selectingEnd) hoverDate = undefined;
							}}
						>
							{#each weeks as week, w (w)}
								<div class="days-row" role="row">
									{#each week as d, i (i)}
										<!-- The day button inside the cell takes focus, not the cell -->
										<!-- svelte-ignore a11y_interactive_supports_focus -->
										<div
											class={buildCellClasses(d)}
											role="gridcell"
											onmouseenter={() => {
												if (selectingEnd && !d.isDisabled) hoverDate = d.date;
											}}
										>
											<button
												type="button"
												class={buildButtonClasses(d)}
												disabled={d.isDisabled}
												tabindex={tabbableDate && d.date.isSame(tabbableDate, 'date') ? 0 : -1}
												aria-label={d.ariaLabel}
												aria-pressed={d.isSelected}
												aria-current={d.isToday ? 'date' : undefined}
												data-date={d.iso}
												onfocus={() => handleDayFocus(d)}
												onclick={(e) => handleDayClick(d, e)}
											>
												{d.text}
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
	</FormGroup>
</div>

<style>
	.drp-container {
		position: relative;
	}

	.drp-field {
		position: relative;
	}

	.drp-input-wrap {
		position: relative;
		display: flex;
		align-items: center;
		width: 100%;
		margin: 0;
		font: inherit;
		text-align: left;
		font-size: 1rem;
		line-height: 1.5rem;
		padding: 0.25rem 0.5rem;
		border: 1px solid var(--border-color);
		background-color: var(--input-bg-color);
		color: var(--text-color);
		border-radius: var(--ui-radius);
		box-sizing: border-box;
		cursor: pointer;
		user-select: none;
		min-height: 2.125rem;
		transition: border-color 0.15s ease;
	}

	.drp-input-wrap:focus {
		outline: none;
		border-color: var(--accent-color);
	}

	.drp-input-wrap:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: 1px;
	}

	.drp-input-wrap.drp-open {
		border-color: var(--accent-color);
	}

	.drp-input-wrap.drp-disabled {
		opacity: 0.5;
		cursor: not-allowed;
		background: var(--border-color);
		pointer-events: none;
	}

	.drp-display-text {
		flex: 1;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		padding-right: 1.5rem;
	}

	.drp-placeholder {
		color: #9ca3af;
	}

	/* Positioned against .drp-field, which includes the trigger's 1px border */
	.drp-clear {
		position: absolute;
		right: calc(0.5rem + 1px);
		top: 50%;
		transform: translateY(-50%);
		line-height: 0;
	}

	/* ---- Calendar ---- */

	/* Position and top-layer promotion come from the floating attachment */
	.calendar {
		width: 19rem;
		text-align: center;
		z-index: 10;
		background-color: var(--paper-body-bg);
		border: 1px solid var(--border-color);
		border-radius: var(--ui-radius);
		box-shadow: 0 0.5rem 1rem rgba(0, 0, 0, 0.15);
		padding: 0.5rem;
		/* Typography the calendar inherited when it sat inside the trigger */
		font-size: 1rem;
		line-height: 1.5rem;
		color: var(--text-color);
		user-select: none;
	}

	/* Focus lands on the panel itself only when a click hits no control inside it */
	.calendar:focus {
		outline: none;
	}

	.month-label:focus-visible,
	.year-button:focus-visible,
	.day-button:focus-visible {
		outline: 2px solid var(--ui-focus-color);
		outline-offset: 1px;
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

	.selecting-hint {
		font-size: 0.75rem;
		color: var(--ui-primary-text-color);
		font-style: italic;
		margin-bottom: 0.25rem;
		opacity: 0.75;
	}

	/* ---- Year picker ---- */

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

	/* ---- Days grid ---- */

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

	.days-grid {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		margin-top: 0.5rem;
	}

	/* Rows exist for the grid semantics only; their cells lay out in .days-grid */
	.days-row {
		display: contents;
	}

	/* ---- Day cells (range background strip) ---- */

	.day-cell {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		height: 2.375rem;
	}

	/* Background strip pseudo-element */
	.day-cell.in-range::before {
		content: '';
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
		height: 2rem;
		left: 0;
		right: 0;
		background-color: rgba(var(--ui-primary-rgbc), 0.12);
		z-index: 0;
	}

	/* Start: strip runs from center to right edge */
	.day-cell.in-range.range-start::before {
		left: 50%;
	}

	/* End: strip runs from left edge to center */
	.day-cell.in-range.range-end::before {
		right: 50%;
	}

	/* Single day: no strip */
	.day-cell.in-range.single-day::before {
		display: none;
	}

	/* ---- Day buttons ---- */

	.day-button {
		position: relative;
		z-index: 1;
		color: var(--text-color);
		width: 2.125rem;
		height: 2.125rem;
		border-radius: 50%;
		border: none;
		background: transparent;
		cursor: pointer;
		font-size: 0.875rem;
		transition:
			background-color 0.15s ease,
			color 0.15s ease;
		flex-shrink: 0;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.day-button:hover:not(.disabled):not(.selected) {
		background-color: rgba(var(--ui-primary-rgbc), 0.12);
		color: var(--ui-primary-text-color);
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

	/* ---- Dark mode ---- */

	:global(.dark) {
		.days-header-bar {
			background-color: #252529;
		}

		.day-label {
			color: #d1d5db;
		}

		.day-button:hover:not(.disabled):not(.selected) {
			background-color: rgba(var(--ui-accent-rgbc), 0.12);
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

		.day-cell.in-range::before {
			background-color: rgba(var(--ui-accent-rgbc), 0.18);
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

		.selecting-hint {
			color: var(--ui-accent);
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
