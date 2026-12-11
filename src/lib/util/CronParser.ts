/**
 * Parse a CRON expression and calculate the next run date
 * CRON format: minute hour dayOfMonth month dayOfWeek
 * Example: "0 9 * * 1-5" = Every weekday at 9 AM
 */

/** A field of a five-part CRON expression */
export type CronField = 'minute' | 'hour' | 'dayOfMonth' | 'month' | 'dayOfWeek';

const FIELD_RANGES: Record<CronField, [min: number, max: number]> = {
	minute: [0, 59],
	hour: [0, 23],
	dayOfMonth: [1, 31],
	month: [1, 12],
	dayOfWeek: [0, 7] // 0 and 7 are both Sunday
};

const MONTH_NAMES = [
	'JAN',
	'FEB',
	'MAR',
	'APR',
	'MAY',
	'JUN',
	'JUL',
	'AUG',
	'SEP',
	'OCT',
	'NOV',
	'DEC'
];
const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/**
 * Expand one CRON field into the sorted values it matches, or `null` if the field is invalid.
 * Supports `*`, values, ranges (`1-5`), steps (`*\/15`, `10-30/5`, `5/10`), lists of any of
 * these (`1-5,0`) and, for months and weekdays, names (`JAN`, `MON-FRI`). Day of week `7` is
 * returned as `0` (Sunday)
 */
export function expandCronField(field: string, kind: CronField): number[] | null {
	const [min, max] = FIELD_RANGES[kind];
	const names = kind === 'month' ? MONTH_NAMES : kind === 'dayOfWeek' ? DAY_NAMES : undefined;
	const toNumber = (token: string): number | null => {
		if (/^\d+$/.test(token)) {
			const n = Number(token);
			return n >= min && n <= max ? n : null;
		}
		const index = names?.indexOf(token.toUpperCase()) ?? -1;
		if (index < 0) return null;
		return kind === 'month' ? index + 1 : index;
	};

	const values = new Set<number>();
	for (const part of field.split(',')) {
		const match = /^([^/]+)(?:\/(\d+))?$/.exec(part);
		if (!match) return null;
		const [, range, stepText] = match;
		const step = stepText === undefined ? 1 : Number(stepText);
		if (step < 1) return null;

		let start: number | null;
		let end: number | null;
		if (range === '*') {
			start = min;
			end = max;
		} else if (range.includes('-')) {
			const bounds = range.split('-');
			if (bounds.length !== 2) return null;
			start = toNumber(bounds[0]);
			end = toNumber(bounds[1]);
		} else {
			start = toNumber(range);
			// `5/10` means "from 5 to the end, every 10"
			end = stepText === undefined ? start : max;
		}
		if (start === null || end === null || start > end) return null;

		for (let v = start; v <= end; v += step) values.add(kind === 'dayOfWeek' && v === 7 ? 0 : v);
	}
	return [...values].sort((a, b) => a - b);
}

interface CronParts {
	minute: Set<number>;
	hour: Set<number>;
	dayOfMonth: Set<number>;
	month: Set<number>;
	dayOfWeek: Set<number>;
	/** Both day fields are restricted (neither starts with `*`): a day matching either runs */
	eitherDay: boolean;
}

export class CronParser {
	/**
	 * Get the next run date from a CRON expression
	 * @param cronExpression - CRON expression string (e.g., "0 9 * * 1-5")
	 * @param fromDate - Starting date (defaults to now)
	 * @returns Next run date, or null if invalid
	 */
	static getNextRunDate(cronExpression: string, fromDate: Date = new Date()): Date | null {
		try {
			const parts = CronParser.parseCronExpression(cronExpression);
			if (!parts) return null;

			const startDate = new Date(fromDate);
			startDate.setSeconds(0);
			startDate.setMilliseconds(0);

			// Start from the next minute
			startDate.setMinutes(startDate.getMinutes() + 1);

			// Look ahead up to 5 years, so leap-day schedules (29 Feb) are found too
			const limit = new Date(startDate);
			limit.setFullYear(limit.getFullYear() + 5);
			const currentDate = new Date(startDate);

			while (currentDate <= limit) {
				if (!CronParser.matchesDay(currentDate, parts)) {
					// Skip to the next midnight
					currentDate.setHours(24, 0, 0, 0);
				} else if (!parts.hour.has(currentDate.getHours())) {
					// Skip to the next hour
					currentDate.setHours(currentDate.getHours() + 1, 0, 0, 0);
				} else if (!parts.minute.has(currentDate.getMinutes())) {
					currentDate.setMinutes(currentDate.getMinutes() + 1);
				} else {
					return currentDate;
				}
			}

			return null; // No match found within reasonable time
		} catch (error) {
			console.error('Error parsing CRON expression:', error);
			return null;
		}
	}

	/**
	 * Get multiple next run dates
	 * @param cronExpression - CRON expression string
	 * @param count - Number of future dates to return (default 5)
	 * @param fromDate - Starting date (defaults to now)
	 * @returns Array of next run dates
	 */
	static getNextRunDates(
		cronExpression: string,
		count: number = 5,
		fromDate: Date = new Date()
	): Date[] {
		const dates: Date[] = [];
		let currentDate = new Date(fromDate);

		for (let i = 0; i < count; i++) {
			const nextDate = CronParser.getNextRunDate(cronExpression, currentDate);
			if (!nextDate) break;
			dates.push(nextDate);
			// Move to just after this date (add 1 second) to find the next occurrence
			currentDate = new Date(nextDate.getTime() + 1000);
		}

		return dates;
	}

	/**
	 * Parse CRON expression into the values each field matches
	 */
	private static parseCronExpression(expression: string): CronParts | null {
		const trimmed = expression.trim();
		const parts = trimmed.split(/\s+/);

		if (parts.length !== 5) {
			console.error('Invalid CRON expression: must have 5 parts');
			return null;
		}

		const fields: CronField[] = ['minute', 'hour', 'dayOfMonth', 'month', 'dayOfWeek'];
		const expanded = fields.map((field, i) => expandCronField(parts[i], field));
		if (expanded.some((values) => values === null)) return null;
		const [minute, hour, dayOfMonth, month, dayOfWeek] = expanded.map((v) => new Set(v));

		return {
			minute,
			hour,
			dayOfMonth,
			month,
			dayOfWeek,
			eitherDay: !parts[2].startsWith('*') && !parts[4].startsWith('*')
		};
	}

	/**
	 * Check if a date's day (month, day of month, day of week) matches. As in standard cron,
	 * when both day fields are restricted a day matching either one counts
	 */
	private static matchesDay(date: Date, parts: CronParts): boolean {
		if (!parts.month.has(date.getMonth() + 1)) return false;
		const dayOfMonth = parts.dayOfMonth.has(date.getDate());
		const dayOfWeek = parts.dayOfWeek.has(date.getDay());
		return parts.eitherDay ? dayOfMonth || dayOfWeek : dayOfMonth && dayOfWeek;
	}

	/**
	 * Get a human-readable description of when the CRON will run next
	 */
	static getNextRunDescription(cronExpression: string): string {
		const nextDate = CronParser.getNextRunDate(cronExpression);
		if (!nextDate) return 'Invalid CRON expression';

		const now = new Date();
		const diff = nextDate.getTime() - now.getTime();
		const minutes = Math.floor(diff / 60000);
		const hours = Math.floor(minutes / 60);
		const days = Math.floor(hours / 24);

		if (minutes < 1) return 'in less than a minute';
		if (minutes < 60) return `in ${minutes} minute${minutes !== 1 ? 's' : ''}`;
		if (hours < 24) return `in ${hours} hour${hours !== 1 ? 's' : ''}`;
		if (days < 7) return `in ${days} day${days !== 1 ? 's' : ''}`;

		// Format the date
		const options: Intl.DateTimeFormatOptions = {
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		};

		return `on ${nextDate.toLocaleDateString('en-US', options)}`;
	}

	/**
	 * Validate a CRON expression
	 */
	static isValid(cronExpression: string): boolean {
		const parts = CronParser.parseCronExpression(cronExpression);
		return parts !== null;
	}
}

// Export utility functions
export function getNextCronRunDate(cronExpression: string, fromDate?: Date): Date | null {
	return CronParser.getNextRunDate(cronExpression, fromDate);
}

export function getNextCronRunDates(
	cronExpression: string,
	count?: number,
	fromDate?: Date
): Date[] {
	return CronParser.getNextRunDates(cronExpression, count, fromDate);
}

export function getNextCronRunDescription(cronExpression: string): string {
	return CronParser.getNextRunDescription(cronExpression);
}

export function validateCronExpression(cronExpression: string): boolean {
	return CronParser.isValid(cronExpression);
}
