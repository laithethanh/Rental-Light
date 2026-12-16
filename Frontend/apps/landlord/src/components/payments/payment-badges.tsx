import type { PaymentMethod } from "@repo/types";
import { StatusBadge } from "@repo/ui";
import { Banknote, Landmark, Wallet } from "lucide-react";
import { cn } from "../../lib/cn";
import { PAYMENT_METHOD_LABEL } from "../../lib/payments";

export function PaymentStatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  return (
    <StatusBadge domain="payment" status={status} className={className} />
  );
}

const METHOD_ICON = {
  cash: Banknote,
  bank_transfer: Landmark,
  deposit_offset: Wallet,
} as const;

export function PaymentMethodBadge({
  method,
  className,
}: {
  method: PaymentMethod;
  className?: string;
}) {
  const Icon = METHOD_ICON[method];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium whitespace-nowrap text-muted-foreground",
        className,
      )}
    >
      <Icon className="size-3.5" strokeWidth={1.9} aria-hidden />
      {PAYMENT_METHOD_LABEL[method]}
    </span>
  );
}
