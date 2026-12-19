import { cn } from "@repo/ui";
import {
  REPORT_REASON_LABELS,
  REPORT_REASON_TONES,
  REPORT_TARGET_TYPE_LABELS,
  type ReportReason,
  type ReportTargetType,
  type ReportTone,
} from "../../lib/report-labels";

const TONE_CLASS: Record<ReportTone, string> = {
  red: "bg-status-red-bg text-status-red-fg",
  indigo: "bg-status-indigo-bg text-status-indigo-fg",
  yellow: "bg-status-yellow-bg text-status-yellow-fg",
  gray: "bg-status-gray-bg text-status-gray-fg",
};

export interface ReportReasonBadgeProps {
  reason: ReportReason;
  className?: string;
}

export function ReportReasonBadge({
  reason,
  className,
}: ReportReasonBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONE_CLASS[REPORT_REASON_TONES[reason]],
        className,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden />
      {REPORT_REASON_LABELS[reason]}
    </span>
  );
}

export interface ReportTargetTypeBadgeProps {
  targetType: ReportTargetType;
  className?: string;
}

export function ReportTargetTypeBadge({
  targetType,
  className,
}: ReportTargetTypeBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-muted-foreground",
        className,
      )}
    >
      {REPORT_TARGET_TYPE_LABELS[targetType]}
    </span>
  );
}
