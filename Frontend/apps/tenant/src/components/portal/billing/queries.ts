"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type {
  BillStatus,
  Payment,
  PaymentReceipt,
  PaymentStatus,
} from "@repo/types";
import { useApiQuery } from "@/hooks/use-api-query";
import { billingApi, paymentApi, publicApi } from "@/lib/api-domains";

export const BILL_PAGE_SIZE = 10;

export const billingQueryKeys = {
  bills: (status?: BillStatus) => ["bills", "list", status ?? "all"] as const,
  bill: (billId: number) => ["bills", "detail", billId] as const,
  billPayments: (billId: number) => ["bills", "payments", billId] as const,
  myPayments: (status?: PaymentStatus) =>
    ["payments", "list", status ?? "all"] as const,
  payment: (paymentId: number) => ["payments", "detail", paymentId] as const,
  receipt: (paymentId: number) => ["payments", "receipt", paymentId] as const,
  housePayment: (slug: string) =>
    ["houses", "payment-config", slug] as const,
};

export function useBills(status?: BillStatus) {
  return useInfiniteQuery({
    queryKey: billingQueryKeys.bills(status),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      billingApi.listMyBills({
        status,
        page: pageParam,
        limit: BILL_PAGE_SIZE,
      }),
    getNextPageParam: (lastPage) => {
      const pagination = lastPage.pagination;

      if (pagination === null) {
        return undefined;
      }

      return pagination.page < pagination.totalPages
        ? pagination.page + 1
        : undefined;
    },
  });
}

export function useBillDetail(billId: number | null) {
  return useApiQuery(
    billingQueryKeys.bill(billId ?? 0),
    () => billingApi.getBill(billId ?? 0),
    { enabled: billId !== null },
  );
}

export function useBillPayments(billId: number | null) {
  return useApiQuery(
    billingQueryKeys.billPayments(billId ?? 0),
    () =>
      billingApi.listBillPayments(billId ?? 0, { page: 1, limit: 50 }),
    { enabled: billId !== null },
  );
}

export function useMyPayments(status?: PaymentStatus) {
  return useInfiniteQuery({
    queryKey: billingQueryKeys.myPayments(status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      paymentApi.listMine({
        cursor: pageParam ?? undefined,
        status,
        limit: 20,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}

export function usePaymentDetail(paymentId: number | null) {
  return useApiQuery<Payment>(
    billingQueryKeys.payment(paymentId ?? 0),
    () => paymentApi.get(paymentId ?? 0),
    { enabled: paymentId !== null },
  );
}

export function usePaymentReceipt(
  paymentId: number | null,
  enabled: boolean,
) {
  return useApiQuery<PaymentReceipt>(
    billingQueryKeys.receipt(paymentId ?? 0),
    () => paymentApi.getReceipt(paymentId ?? 0),
    { enabled: enabled && paymentId !== null },
  );
}

export function useHousePaymentConfig(slug: string | null) {
  return useApiQuery(
    billingQueryKeys.housePayment(slug ?? ""),
    () => publicApi.getHouse(slug ?? ""),
    { enabled: slug !== null && slug !== "", staleTime: 5 * 60 * 1000 },
  );
}
