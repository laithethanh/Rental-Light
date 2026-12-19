import { subscriptionInvoiceKindLabel } from "@repo/formatters";
import type { SubscriptionInvoiceKind } from "@repo/types";
import { cn } from "@repo/ui";

export interface SubscriptionInvoiceKindBadgeProps {
  kind: SubscriptionInvoiceKind;
  className?: string;
}

export function SubscriptionInvoiceKindBadge({
  kind,
  className,
}: SubscriptionInvoiceKindBadgeProps) {
  const isAdjustment = kind === "adjustment";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        isAdjustment
          ? "bg-status-indigo-bg text-status-indigo-fg"
          : "bg-status-gray-bg text-status-gray-fg",
        className,
      )}
    >
      {subscriptionInvoiceKindLabel(kind)}
    </span>
  );
}
