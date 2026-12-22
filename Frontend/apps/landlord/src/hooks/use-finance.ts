import type {
  LandlordPayoutStatus,
  PayoutRecoveryStatus,
} from "@repo/types";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { landlordFinanceApi } from "../lib/finance-api";
import { queryKeys } from "../lib/query-keys";

const PAGE_SIZE = 10;

export function useMyPayouts(page: number, status: LandlordPayoutStatus | "all") {
  return useQuery({
    queryKey: queryKeys.myPayouts({
      page,
      limit: PAGE_SIZE,
      status,
    }),
    queryFn: () =>
      landlordFinanceApi.listMyPayouts({
        page,
        limit: PAGE_SIZE,
        ...(status === "all" ? {} : { status }),
      }),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useMyPayout(payoutId: number | null) {
  return useQuery({
    queryKey: queryKeys.myPayout(payoutId ?? 0),
    queryFn: () => landlordFinanceApi.getMyPayout(payoutId as number),
    enabled: payoutId !== null && payoutId > 0,
    staleTime: 15_000,
  });
}

export function useMyRecoveries(
  page: number,
  status: PayoutRecoveryStatus | "all",
) {
  return useQuery({
    queryKey: queryKeys.myPayoutRecoveries({
      page,
      limit: PAGE_SIZE,
      status,
    }),
    queryFn: () =>
      landlordFinanceApi.listMyRecoveries({
        page,
        limit: PAGE_SIZE,
        ...(status === "all" ? {} : { status }),
      }),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}
