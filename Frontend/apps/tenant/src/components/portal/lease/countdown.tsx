"use client";

import { useMemo } from "react";
import { useCountdown } from "@repo/ui";
import { secondsUntil } from "@/lib/format";
import { cn } from "@/lib/utils";

const pad = (value: number): string => String(value).padStart(2, "0");

export function formatCountdown(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours} giờ ${pad(minutes)} phút`;
  }

  if (minutes > 0) {
    return `${minutes} phút ${pad(seconds)} giây`;
  }

  return `${seconds} giây`;
}

interface DepositCountdownProps {
  expiredAt: string;
  className?: string;
}

export function DepositCountdown({ expiredAt, className }: DepositCountdownProps) {
  const initialSeconds = useMemo(() => secondsUntil(expiredAt), [expiredAt]);
  const { secondsLeft, isActive } = useCountdown(initialSeconds);

  return (
    <span
      aria-live="off"
      className={cn("tabular-nums", !isActive && "text-status-red-fg", className)}
    >
      {isActive ? `Còn ${formatCountdown(secondsLeft)}` : "Đã hết hạn giữ phòng"}
    </span>
  );
}
