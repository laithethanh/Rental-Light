import {
  formatDate,
  formatDateTime,
  formatRelativeTime,
} from "@repo/formatters";
import { cn } from "../lib/cn";

export type DateTimeTextMode = "absolute" | "relative" | "date";

export interface DateTimeTextProps {
  value: string | Date | null | undefined;
  mode?: DateTimeTextMode;
  className?: string;
}

export function DateTimeText({
  value,
  mode = "absolute",
  className,
}: DateTimeTextProps) {
  const text =
    mode === "relative"
      ? formatRelativeTime(value)
      : mode === "date"
        ? formatDate(value)
        : formatDateTime(value);

  const iso =
    value instanceof Date
      ? value.toISOString()
      : value === null || value === undefined || value === ""
        ? undefined
        : value;

  return (
    <time
      dateTime={iso}
      title={mode === "relative" ? formatDateTime(value) : undefined}
      className={cn("whitespace-nowrap tabular-nums", className)}
    >
      {text}
    </time>
  );
}
