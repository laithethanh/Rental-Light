import type { QueryClient } from "@tanstack/react-query";
import type {
  LandlordSubscription,
  SubscriptionInvoice,
  SubscriptionInvoiceStatus,
} from "@repo/types";
import { formatDate, formatDecimal } from "@repo/formatters";
import { queryKeys } from "./query-keys";

export const isUnpaidInvoiceStatus = (
  status: SubscriptionInvoiceStatus,
): boolean => status === "pending" || status === "overdue";

export const isUnpaidInvoice = (invoice: SubscriptionInvoice): boolean =>
  isUnpaidInvoiceStatus(invoice.status);

export const getUnpaidInvoices = (
  subscription: LandlordSubscription | undefined,
): SubscriptionInvoice[] => subscription?.invoices?.filter(isUnpaidInvoice) ?? [];

const INVOICE_STATUS_RANK: Record<SubscriptionInvoiceStatus, number> = {
  overdue: 0,
  pending: 1,
  paid: 2,
  canceled: 3,
};

const invoiceTime = (value: string): number => {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
};

export const sortInvoicesForDisplay = (
  invoices: readonly SubscriptionInvoice[],
): SubscriptionInvoice[] =>
  [...invoices].sort((left, right) => {
    const rankDiff =
      INVOICE_STATUS_RANK[left.status] - INVOICE_STATUS_RANK[right.status];
    if (rankDiff !== 0) return rankDiff;

    if (isUnpaidInvoiceStatus(left.status)) {
      return invoiceTime(left.dueDate) - invoiceTime(right.dueDate);
    }

    return invoiceTime(right.periodStart) - invoiceTime(left.periodStart);
  });

export const formatSubscriptionPeriod = (
  start: string | null | undefined,
  end: string | null | undefined,
): string => {
  const startLabel = formatDate(start);
  const endLabel = formatDate(end);
  if (startLabel === "-" && endLabel === "-") return "-";
  return `${startLabel} – ${endLabel}`;
};

export const formatVatPercent = (value: string): string => {
  const trimmed = value.trim();
  if (trimmed === "") return "0";
  const decimals = /\.0+$/.test(trimmed) ? 0 : 2;
  return `${formatDecimal(trimmed, decimals)}%`;
};

export const invalidateSubscriptionQueries = (
  queryClient: QueryClient,
  houseId?: number | null,
): void => {
  void queryClient.invalidateQueries({
    queryKey: queryKeys.subscriptions(),
  });

  if (houseId !== undefined && houseId !== null) {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.houseSubscription(houseId),
    });
    return;
  }

  void queryClient.invalidateQueries({
    queryKey: ["landlord", "subscription"],
  });
};
