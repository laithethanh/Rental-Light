import { getStatusMeta } from "@repo/formatters";
import type { StatusDomain, StatusVariant } from "@repo/types";
import { cn } from "../lib/cn";

const VARIANT_CLASS: Record<StatusVariant, string> = {
  green: "bg-status-green-bg text-status-green-fg",
  indigo: "bg-status-indigo-bg text-status-indigo-fg",
  yellow: "bg-status-yellow-bg text-status-yellow-fg",
  red: "bg-status-red-bg text-status-red-fg",
  gray: "bg-status-gray-bg text-status-gray-fg",
};

export interface StatusBadgeProps {
  domain: StatusDomain;
  status: string;
  className?: string;
}

export function StatusBadge({ domain, status, className }: StatusBadgeProps) {
  const meta = getStatusMeta(domain, status);

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        VARIANT_CLASS[meta.variant],
        className,
      )}
    >
      {meta.label}
    </span>
  );
}
