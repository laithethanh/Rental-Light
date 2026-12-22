import type { MoveOutRequest } from "@repo/types";
import { toast } from "@repo/ui";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { fanoutHouseContracts } from "../lib/contract-fanout";
import { getErrorMessage, refreshOnConflict } from "../lib/errors";
import { moveOutApi } from "../lib/lease-api";
import { queryKeys } from "../lib/query-keys";

export function useContractMoveOuts(contractId: number | null) {
  return useQuery({
    queryKey: queryKeys.contractMoveOuts(contractId ?? 0),
    queryFn: () => moveOutApi.list(contractId as number),
    enabled: contractId !== null && contractId > 0,
    staleTime: 15_000,
  });
}

export function useHouseMoveOutAggregate(houseId: number | null) {
  return useQuery({
    queryKey: queryKeys.houseMoveOutAggregate(houseId ?? 0),
    queryFn: () =>
      fanoutHouseContracts<MoveOutRequest[]>(houseId as number, (contract) =>
        moveOutApi.list(contract.id),
      ),
    enabled: houseId !== null && houseId > 0,
    staleTime: 15_000,
  });
}

export function useMoveOutActions(houseId: number | null) {
  const queryClient = useQueryClient();
  const id = houseId ?? 0;

  const invalidate = async (contractId: number) => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.contractMoveOuts(contractId),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.contract(contractId),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.contractSettlement(contractId),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.houseMoveOutAggregate(id),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.houseSettlementAggregate(id),
      }),
      queryClient.invalidateQueries({ queryKey: queryKeys.houseDashboard(id) }),
    ]);
  };

  const onError = (
    error: unknown,
    action: string,
    contractId: number,
  ) => {
    const conflict = refreshOnConflict(queryClient, error, id);
    if (conflict) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contractMoveOuts(contractId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.houseMoveOutAggregate(id),
      });
    }
    toast.error(
      getErrorMessage(
        error,
        `${action}. Vui lòng thử lại.`,
        `${action} vì yêu cầu trả phòng hoặc hợp đồng liên quan vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`,
      ),
    );
  };

  const approve = useMutation({
    mutationFn: (variables: { requestId: number; contractId: number }) =>
      moveOutApi.approve(variables.requestId),
    onSuccess: async (_data, variables) => {
      toast.success("Đã duyệt yêu cầu trả phòng.");
      await invalidate(variables.contractId);
    },
    onError: (error, variables) =>
      onError(error, "Không thể duyệt yêu cầu trả phòng", variables.contractId),
  });

  const reject = useMutation({
    mutationFn: (variables: {
      requestId: number;
      contractId: number;
      rejectReason: string;
    }) =>
      moveOutApi.reject(variables.requestId, {
        rejectReason: variables.rejectReason,
      }),
    onSuccess: async (_data, variables) => {
      toast.success("Đã từ chối yêu cầu trả phòng.");
      await invalidate(variables.contractId);
    },
    onError: (error, variables) =>
      onError(
        error,
        "Không thể từ chối yêu cầu trả phòng",
        variables.contractId,
      ),
  });

  return { approve, reject };
}
