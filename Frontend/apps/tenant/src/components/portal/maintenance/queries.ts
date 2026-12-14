"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type {
  ContractSummary,
  MaintenancePriority,
  MaintenanceRequestDetail,
  MaintenanceStatus,
} from "@repo/types";
import { useApiQuery } from "@/hooks/use-api-query";
import { contractApi, maintenanceApi } from "@/lib/api-domains";

export const MAINTENANCE_PAGE_SIZE = 10;

export const maintenanceQueryKeys = {
  list: (status?: MaintenanceStatus, priority?: MaintenancePriority) =>
    ["maintenance", "list", status ?? "all", priority ?? "all"] as const,
  detail: (requestId: number) =>
    ["maintenance", "detail", requestId] as const,
  activeContracts: () => ["maintenance", "active-contracts"] as const,
};

export function useMaintenanceList(
  status?: MaintenanceStatus,
  priority?: MaintenancePriority,
) {
  return useInfiniteQuery({
    queryKey: maintenanceQueryKeys.list(status, priority),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      maintenanceApi.listMine({
        status,
        priority,
        page: pageParam,
        limit: MAINTENANCE_PAGE_SIZE,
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

export function useMaintenanceDetail(requestId: number | null) {
  return useApiQuery<MaintenanceRequestDetail>(
    maintenanceQueryKeys.detail(requestId ?? 0),
    () => maintenanceApi.get(requestId ?? 0),
    {
      enabled: requestId !== null,
      refetchInterval: (query) => {
        const status = query.state.data?.status;

        return status === "open" ||
          status === "assigned" ||
          status === "processing"
          ? 20_000
          : false;
      },
    },
  );
}

export function useActiveContractsForMaintenance() {
  return useApiQuery<ContractSummary[]>(
    maintenanceQueryKeys.activeContracts(),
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
