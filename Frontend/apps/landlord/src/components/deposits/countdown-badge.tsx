import { useCountdown } from "@repo/ui";
import { TimerReset } from "lucide-react";
import { useMemo } from "react";
import { secondsUntil } from "@repo/formatters";
import { cn } from "../../lib/cn";

export interface CountdownBadgeProps {
  expiresAt: string;
  className?: string;
}

const pad = (value: number): string => String(value).padStart(2, "0");

const formatCountdown = (seconds: number): string => {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remaining = seconds % 60;

  if (days > 0) {
    return `${days} ngày ${hours} giờ`;
  }

  return `${pad(hours)}:${pad(minutes)}:${pad(remaining)}`;
};

export function CountdownBadge({ expiresAt, className }: CountdownBadgeProps) {
  const initialSeconds = useMemo(() => secondsUntil(expiresAt), [expiresAt]);
  const { secondsLeft } = useCountdown(initialSeconds);

  const expired = secondsLeft <= 0;
  const urgent = !expired && secondsLeft <= 3_600;
  const soon = !expired && secondsLeft <= 86_400;

  return (
    <span
      role="timer"
      aria-label={
        expired
          ? "Đã quá hạn giữ chỗ"
          : `Còn ${formatCountdown(secondsLeft)} trước khi hết hạn giữ cọc`
      }
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums",
        expired
          ? "bg-status-red-bg text-status-red-fg"
          : urgent
            ? "bg-status-red-bg text-status-red-fg"
            : soon
              ? "bg-status-yellow-bg text-status-yellow-fg"
              : "bg-muted text-muted-foreground",
        className,
      )}
    >
      <TimerReset className="size-3.5" strokeWidth={1.9} aria-hidden />
      {expired ? "Đã quá hạn giữ chỗ" : `Còn ${formatCountdown(secondsLeft)}`}
    </span>
  );
}
