export const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const VIETNAM_UTC_OFFSET = '+07:00';

export type DateInput = Date | string | number;

export interface VietnamDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: string;
}

const HAS_TIME_ZONE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

const pad = (value: number, length: number = 2): string => String(value).padStart(length, '0');

const toValidDate = (value: string): Date => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid date input: ${value}`);
  }
  return date;
};

export const parseUtcDate = (input: DateInput): Date => {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      throw new RangeError('Invalid date input: Invalid Date');
    }
    return new Date(input.getTime());
  }

  if (typeof input === 'number') {
    return toValidDate(new Date(input).toISOString());
  }

  const trimmed = String(input).trim();
  if (!trimmed) {
    throw new RangeError('Invalid date input: empty string');
  }

  const normalized = HAS_TIME_ZONE.test(trimmed)
    ? trimmed
    : `${trimmed.replace(' ', 'T')}Z`;

  return toValidDate(normalized);
};

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: VIETNAM_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  weekday: 'long',
});

export const getVietnamTimeParts = (input: DateInput): VietnamDateTimeParts => {
  const date = parseUtcDate(input);
  const parts = Object.fromEntries(
    partsFormatter.formatToParts(date).map(({ type, value }) => [type, value])
  );

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
    weekday: parts.weekday,
  };
};

export const formatVietnamDateTime = (input: DateInput): string => {
  const { year, month, day, hour, minute, second } = getVietnamTimeParts(input);
  return `${pad(day)}/${pad(month)}/${year} ${pad(hour)}:${pad(minute)}:${pad(second)}`;
};

export const toVietnamISOString = (input: DateInput): string => {
  const { year, month, day, hour, minute, second } = getVietnamTimeParts(input);
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}${VIETNAM_UTC_OFFSET}`;
};

export const vietnamTimeToUtc = (input: string): Date => {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new RangeError('Invalid date input: empty string');
  }

  const normalized = HAS_TIME_ZONE.test(trimmed)
    ? trimmed
    : `${trimmed.replace(' ', 'T')}${VIETNAM_UTC_OFFSET}`;

  return toValidDate(normalized);
};

export const nowInVietnam = (): VietnamDateTimeParts => getVietnamTimeParts(new Date());


const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const parseDateOnlyUtc = (value: string): Date => {
  const match = DATE_ONLY_PATTERN.exec(value);

  if (match === null) {
    throw new RangeError(`Invalid date-only input: ${value}`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new RangeError(`Invalid date-only input: ${value}`);
  }

  return date;
};

const formatUtcDateOnly = (date: Date): string =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

export const toVietnamDateOnly = (input: DateInput): string => {
  const { year, month, day } = getVietnamTimeParts(input);
  return `${year}-${pad(month)}-${pad(day)}`;
};

export const addDaysToVietnamDate = (dateOnly: string, days: number): string => {
  const date = parseDateOnlyUtc(dateOnly);
  date.setUTCDate(date.getUTCDate() + days);
  return formatUtcDateOnly(date);
};

export const viVietnamDateStartUtc = (dateOnly: string): Date => {
  parseDateOnlyUtc(dateOnly);
  return toValidDate(`${dateOnly}T00:00:00${VIETNAM_UTC_OFFSET}`);
};

export interface PreviousVietnamWeekRange {
  periodStart: string;
  periodEnd: string;
  currentWeekStart: string;
  periodCutoff: Date;
}

export const getPreviousVietnamWeekRange = (
  now: DateInput = new Date(),
): PreviousVietnamWeekRange => {
  const today = toVietnamDateOnly(now);
  const weekday = parseDateOnlyUtc(today).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  const currentWeekStart = addDaysToVietnamDate(today, -daysSinceMonday);
  const periodStart = addDaysToVietnamDate(currentWeekStart, -7);
  const periodEnd = addDaysToVietnamDate(currentWeekStart, -1);

  return {
    periodStart,
    periodEnd,
    currentWeekStart,
    periodCutoff: viVietnamDateStartUtc(currentWeekStart),
  };
};

export const isFutureVietnamPeriod = (
  year: number,
  month: number,
  now: DateInput = new Date(),
): boolean => {
  const current = getVietnamTimeParts(now);
  return year > current.year || (year === current.year && month > current.month);
};
