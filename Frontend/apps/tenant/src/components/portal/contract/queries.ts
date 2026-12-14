"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { ContractDetail, ContractStatus } from "@repo/types";
import { useApiQuery } from "@/hooks/use-api-query";
import { contractApi } from "@/lib/api-domains";

export const CONTRACT_PAGE_SIZE = 10;

export const contractQueryKeys = {
  list: (status?: ContractStatus) =>
    ["contracts", "list", status ?? "all"] as const,
  detail: (contractId: number) =>
    ["contracts", "detail", contractId] as const,
};

export function useContracts(status?: ContractStatus) {
  return useInfiniteQuery({
    queryKey: contractQueryKeys.list(status),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      contractApi.listMine({
        status,
        as: "tenant",
        page: pageParam,
        limit: CONTRACT_PAGE_SIZE,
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

export function useContractDetail(contractId: number | null) {
  return useApiQuery<ContractDetail>(
    contractQueryKeys.detail(contractId ?? 0),
    () => contractApi.get(contractId ?? 0),
    { enabled: contractId !== null },
  );
}
