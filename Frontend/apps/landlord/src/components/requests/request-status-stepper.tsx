import type { RentalRequestStatus } from "@repo/types";
import { Check } from "lucide-react";
import { cn } from "../../lib/cn";

const STEPS = [
  { status: "pending", label: "Chờ duyệt" },
  { status: "confirmed", label: "Đã xác nhận" },
  { status: "viewed", label: "Đã xem phòng" },
  { status: "completed", label: "Hoàn tất" },
] as const;

const TERMINAL_STATUSES: readonly RentalRequestStatus[] = [
  "rejected",
  "canceled",
  "no_show",
];

const stageIndexOf = (status: RentalRequestStatus): number => {
  switch (status) {
    case "pending":
      return 0;
    case "confirmed":
      return 1;
    case "viewed":
      return 2;
    case "completed":
      return 3;
    default:
      return -1;
  }
};

export interface RequestStatusStepperProps {
  status: RentalRequestStatus;
  className?: string;
}

export function RequestStatusStepper({
  status,
  className,
}: RequestStatusStepperProps) {
  if (TERMINAL_STATUSES.includes(status)) return null;

  const activeIndex = stageIndexOf(status);

  return (
    <ol className={cn("flex w-full items-start", className)} aria-label="Tiến trình yêu cầu">
      {STEPS.map((step, index) => {
        const done = index < activeIndex;
        const active = index === activeIndex;

        return (
          <li key={step.status} className="relative flex min-w-0 flex-1 flex-col items-center">
            {index > 0 ? (
              <span
                aria-hidden
                className={cn(
                  "absolute top-3.5 right-1/2 left-0 h-0.5",
                  done || active ? "bg-primary/60" : "bg-border",
                )}
              />
            ) : null}
            <span
              className={cn(
                "relative z-10 grid size-7 place-items-center rounded-full border-2 text-[11px] font-semibold tabular-nums",
                done
                  ? "border-primary bg-primary text-primary-foreground"
                  : active
                    ? "border-primary bg-card text-primary ring-4 ring-primary/10"
                    : "border-border bg-card text-muted-foreground",
              )}
              aria-current={active ? "step" : undefined}
            >
              {done ? (
                <Check className="size-3.5" strokeWidth={2.4} aria-hidden />
              ) : (
                index + 1
              )}
            </span>
            <span
              className={cn(
                "mt-1.5 w-full truncate px-0.5 text-center text-[11px] leading-tight",
                active
                  ? "font-semibold text-foreground"
                  : done
                    ? "text-foreground"
                    : "text-muted-foreground",
              )}
            >
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
