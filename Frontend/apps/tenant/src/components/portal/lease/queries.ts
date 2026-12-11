"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type {
  CursorPage,
  Deposit,
  DepositDetail,
  DepositStatus,
  RentalRequest,
  RentalRequestStatus,
} from "@repo/types";
import { depositApi, rentalRequestApi } from "@/lib/api-domains";

export const LEASE_PAGE_SIZE = 10;

export const leaseQueryKeys = {
  rentalRequests: (status?: RentalRequestStatus) =>
    ["rental-requests", status ?? "all"] as const,
  deposits: (status?: DepositStatus) => ["deposits", status ?? "all"] as const,
  deposit: (depositId: number) => ["deposits", "detail", depositId] as const,
};

export function useRentalRequests(status?: RentalRequestStatus) {
  return useInfiniteQuery({
    queryKey: leaseQueryKeys.rentalRequests(status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      rentalRequestApi.listMine({
        status,
        limit: LEASE_PAGE_SIZE,
        cursor: pageParam ?? undefined,
      }),
    getNextPageParam: (lastPage: CursorPage<RentalRequest>) => lastPage.nextCursor,
  });
}

export function useDeposits(status?: DepositStatus) {
  return useInfiniteQuery({
    queryKey: leaseQueryKeys.deposits(status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      depositApi.listMine({
        status,
        limit: LEASE_PAGE_SIZE,
        cursor: pageParam ?? undefined,
      }),
    getNextPageParam: (lastPage: CursorPage<Deposit>) => lastPage.nextCursor,
  });
}

export function useDepositDetail(depositId: number | null) {
  return useQuery<DepositDetail, Error>({
    queryKey: leaseQueryKeys.deposit(depositId ?? 0),
    queryFn: () => depositApi.get(depositId ?? 0),
    enabled: depositId !== null,
  });
}
