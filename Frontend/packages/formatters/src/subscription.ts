import type { SubscriptionInvoiceKind } from "@repo/types";

export const SUBSCRIPTION_INVOICE_KIND_LABELS: Record<
  SubscriptionInvoiceKind,
  string
> = {
  regular: "Định kỳ",
  adjustment: "Điều chỉnh",
};

export const subscriptionInvoiceKindLabel = (kind: string): string =>
  (SUBSCRIPTION_INVOICE_KIND_LABELS as Record<string, string>)[kind] ?? kind;
