import type { Bill, Settlement, SettlementInput } from "@repo/types";
import { toast } from "@repo/ui";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { landlordBillsApi } from "../lib/billing-api";
import { fanoutHouseContracts } from "../lib/contract-fanout";
import { getErrorMessage, refreshOnConflict } from "../lib/errors";
import { contractApi } from "../lib/lease-api";
import { queryKeys } from "../lib/query-keys";

export function useContractSettlement(contractId: number | null) {
  return useQuery({
    queryKey: queryKeys.contractSettlement(contractId ?? 0),
    queryFn: () => contractApi.getSettlement(contractId as number),
    enabled: contractId !== null && contractId > 0,
    staleTime: 10_000,
  });
}

export function useHouseSettlementAggregate(houseId: number | null) {
  return useQuery({
    queryKey: queryKeys.houseSettlementAggregate(houseId ?? 0),
    queryFn: () =>
      fanoutHouseContracts<Settlement | null>(
        houseId as number,
        (contract) => contractApi.getSettlement(contract.id),
        (settlement) => settlement !== null,
      ),
    enabled: houseId !== null && houseId > 0,
    staleTime: 15_000,
  });
}

export function useContractBillOptions(
  houseId: number | null,
  contractId: number | null,
) {
  const enabled =
    houseId !== null &&
    houseId > 0 &&
    contractId !== null &&
    contractId > 0;

  return useQuery({
    queryKey: queryKeys.contractBills(houseId ?? 0, contractId ?? 0),
    queryFn: async (): Promise<Bill[]> => {
      const collected: Bill[] = [];
      let page = 1;
      let totalPages = 1;

      do {
        const result = await landlordBillsApi.listHouseBills(houseId as number, {
          page,
          limit: 100,
        });
        collected.push(
          ...result.data.filter((bill) => bill.contractId === contractId),
        );
        const pagination = result.pagination;
        totalPages = pagination === null ? page : pagination.totalPages;
        page += 1;
      } while (page <= totalPages && page <= 10);

      return collected;
    },
    enabled,
    staleTime: 20_000,
  });
}

export function useSettlementActions(houseId: number | null) {
  const queryClient = useQueryClient();
  const id = houseId ?? 0;

  const invalidate = async (
    contractId: number,
    options?: { completed?: boolean },
  ) => {
    const tasks = [
      queryClient.invalidateQueries({
        queryKey: queryKeys.contractSettlement(contractId),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.contract(contractId),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.houseSettlementAggregate(id),
      }),
      queryClient.invalidateQueries({ queryKey: queryKeys.houseDashboard(id) }),
    ];

    if (options?.completed === true) {
      tasks.push(
        queryClient.invalidateQueries({ queryKey: queryKeys.contracts() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.contractList() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.house(id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.houseBills(id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.houseDeposits(id) }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.houseReceivables(id),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.houseMoveOutAggregate(id),
        }),
      );
    }

    await Promise.all(tasks);
  };

  const onError = (error: unknown, action: string, contractId: number) => {
    const conflict = refreshOnConflict(queryClient, error, id);
    if (conflict) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contractSettlement(contractId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.houseSettlementAggregate(id),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contract(contractId),
      });
    }
    toast.error(
      getErrorMessage(
        error,
        `${action}. Vui lòng thử lại.`,
        `${action} vì bản quyết toán hoặc hợp đồng liên quan vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`,
      ),
    );
  };

  const create = useMutation({
    mutationFn: (variables: { contractId: number; input: SettlementInput }) =>
      contractApi.createSettlement(variables.contractId, variables.input),
    onSuccess: async (_data, variables) => {
      toast.success("Đã lập bản quyết toán.");
      await invalidate(variables.contractId);
    },
    onError: (error, variables) =>
      onError(error, "Không thể lập bản quyết toán", variables.contractId),
  });

  const update = useMutation({
    mutationFn: (variables: {
      contractId: number;
      settlementId: number;
      input: SettlementInput;
    }) =>
      contractApi.updateSettlement(variables.settlementId, variables.input),
    onSuccess: async (_data, variables) => {
      toast.success("Đã lưu thay đổi bản quyết toán.");
      await invalidate(variables.contractId);
    },
    onError: (error, variables) =>
      onError(
        error,
        "Không thể cập nhật bản quyết toán",
        variables.contractId,
      ),
  });

  const confirm = useMutation({
    mutationFn: (variables: { contractId: number; settlementId: number }) =>
      contractApi.confirmSettlement(variables.settlementId),
    onSuccess: async (_data, variables) => {
      toast.success("Đã xác nhận bản quyết toán.");
      await invalidate(variables.contractId);
    },
    onError: (error, variables) =>
      onError(
        error,
        "Không thể xác nhận bản quyết toán",
        variables.contractId,
      ),
  });

  const complete = useMutation({
    mutationFn: (variables: { contractId: number; settlementId: number }) =>
      contractApi.completeSettlement(variables.settlementId),
    onSuccess: async (_data, variables) => {
      toast.success("Đã hoàn tất quyết toán.");
      await invalidate(variables.contractId, { completed: true });
    },
    onError: (error, variables) =>
      onError(
        error,
        "Không thể hoàn tất quyết toán",
        variables.contractId,
      ),
  });

  return { create, update, confirm, complete };
}
