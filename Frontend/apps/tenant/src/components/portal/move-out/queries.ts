"use client";

import type { ContractSummary, MoveOutRequest, Settlement } from "@repo/types";
import { useApiQuery } from "@/hooks/use-api-query";
import { contractApi, moveOutApi } from "@/lib/api-domains";

export const moveOutQueryKeys = {
  activeContracts: () => ["move-out", "active-contracts"] as const,
  requests: (contractId: number) =>
    ["move-out", "requests", contractId] as const,
  settlement: (contractId: number) =>
    ["move-out", "settlement", contractId] as const,
};

export function useActiveContractsForMoveOut() {
  return useApiQuery<ContractSummary[]>(
    moveOutQueryKeys.activeContracts(),
    async () => {
      const page = await contractApi.listMine({
        status: "active",
        as: "tenant",
        limit: 20,
      });

      return page.data;
    },
    { staleTime: 60_000 },
  );
}

export function useMoveOutRequests(contractId: number | null) {
  return useApiQuery<MoveOutRequest[]>(
    moveOutQueryKeys.requests(contractId ?? 0),
    () => moveOutApi.list(contractId ?? 0),
    { enabled: contractId !== null },
  );
}

export function useContractSettlement(contractId: number | null) {
  return useApiQuery<Settlement | null>(
    moveOutQueryKeys.settlement(contractId ?? 0),
    () => contractApi.getSettlement(contractId ?? 0),
    { enabled: contractId !== null },
  );
}
