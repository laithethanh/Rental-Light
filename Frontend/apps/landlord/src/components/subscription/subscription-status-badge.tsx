import type { SubscriptionStatus } from "@repo/types";
import { StatusBadge } from "@repo/ui";

export interface SubscriptionStatusBadgeProps {
  status: SubscriptionStatus;
  className?: string;
}

export function SubscriptionStatusBadge({
  status,
  className,
}: SubscriptionStatusBadgeProps) {
  return (
    <StatusBadge domain="subscription" status={status} className={className} />
  );
}
