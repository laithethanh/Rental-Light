import type { StatusDomain, StatusVariant } from "@repo/types";
import { getStatusMeta } from "@/lib/status";
import { cn } from "@/lib/utils";

const VARIANT_CLASS: Record<StatusVariant, string> = {
  green: "bg-status-green-bg text-status-green-fg",
  indigo: "bg-status-indigo-bg text-status-indigo-fg",
  yellow: "bg-status-yellow-bg text-status-yellow-fg",
  red: "bg-status-red-bg text-status-red-fg",
  gray: "bg-status-gray-bg text-status-gray-fg",
};

interface StatusBadgeProps {
  domain: StatusDomain;
  status: string;
  className?: string;
  withDot?: boolean;
}

export function StatusBadge({
  domain,
  status,
  className,
  withDot = false,
}: StatusBadgeProps) {
  const meta = getStatusMeta(domain, status);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        VARIANT_CLASS[meta.variant],
        className,
      )}
    >
      {withDot && (
        <span className="size-1.5 rounded-full bg-current opacity-80" aria-hidden />
      )}
      {meta.label}
    </span>
  );
}
