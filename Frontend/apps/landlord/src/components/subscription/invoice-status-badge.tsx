import type { SubscriptionInvoiceStatus } from "@repo/types";
import { StatusBadge } from "@repo/ui";

export interface InvoiceStatusBadgeProps {
  status: SubscriptionInvoiceStatus;
  className?: string;
}

export function InvoiceStatusBadge({
  status,
  className,
}: InvoiceStatusBadgeProps) {
  return (
    <StatusBadge
      domain="subscription_invoice"
      status={status}
      className={className}
    />
  );
}
