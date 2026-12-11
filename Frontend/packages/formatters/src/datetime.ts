import dayjs from "dayjs";

const DAY_MS = 24 * 60 * 60 * 1000;

const toDayjs = (value: string | Date | null | undefined) => {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = dayjs(value);

  return parsed.isValid() ? parsed : null;
};

export function formatDate(value: string | Date | null | undefined): string {
  const date = toDayjs(value);

  return date === null ? "—" : date.format("DD/MM/YYYY");
}

export function formatDateTime(value: string | Date | null | undefined): string {
  const date = toDayjs(value);

  return date === null ? "—" : date.format("HH:mm · DD/MM/YYYY");
}

export function formatMonthYear(month: number, year: number): string {
  return `Tháng ${month}/${year}`;
}

export function formatRelativeTime(
  value: string | Date | null | undefined,
  now: Date = new Date(),
): string {
  const date = toDayjs(value);

  if (date === null) {
    return "—";
  }

  const diff = now.getTime() - date.valueOf();

  if (diff < 0) {
    return date.format("DD/MM/YYYY");
  }

  if (diff < 60 * 1000) {
    return "Vừa xong";
  }

  if (diff < 60 * 60 * 1000) {
    return `${Math.floor(diff / (60 * 1000))} phút trước`;
  }

  if (diff < DAY_MS) {
    return `${Math.floor(diff / (60 * 60 * 1000))} giờ trước`;
  }

  if (diff < 7 * DAY_MS) {
    return `${Math.floor(diff / DAY_MS)} ngày trước`;
  }

  return date.format("DD/MM/YYYY");
}

export function formatDateRange(
  start: string | Date | null | undefined,
  end: string | Date | null | undefined,
): string {
  return `${formatDate(start)} – ${formatDate(end)}`;
}

export function isPastDate(value: string | Date | null | undefined): boolean {
  const date = toDayjs(value);

  return date !== null && date.isBefore(dayjs(), "day");
}

export function isPastMoment(value: string | Date | null | undefined): boolean {
  const date = toDayjs(value);

  return date !== null && date.valueOf() <= Date.now();
}

export function secondsUntil(value: string | Date | null | undefined): number {
  const date = toDayjs(value);

  if (date === null) {
    return 0;
  }

  return Math.max(0, Math.ceil((date.valueOf() - Date.now()) / 1000));
}
