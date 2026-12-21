import type { DepositStatus } from "@repo/types";
import { toast } from "@repo/ui";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  CreateHouseDepositInput,
  CreateRefundTransferInput,
  ForfeitDepositInput,
  UpdateRefundTransferInput,
} from "@repo/api-client";
import { getErrorMessage, refreshOnConflict } from "../lib/errors";
import { landlordDepositApi } from "../lib/lease-api";
import { landlordPaymentApi } from "../lib/payment-api";
import { queryKeys } from "../lib/query-keys";

const PAGE_SIZE = 20;

export interface DepositListFilters {
  status?: DepositStatus;
}

export function useHouseDeposits(
  houseId: number | null,
  filters: DepositListFilters,
) {
  const enabled = houseId !== null && houseId > 0;

  return useInfiniteQuery({
    queryKey: queryKeys.houseDeposits(houseId ?? 0, {
      status: filters.status,
    }),
    queryFn: ({ pageParam }) =>
      landlordDepositApi.list(houseId as number, {
        status: filters.status,
        cursor: pageParam ?? undefined,
        limit: PAGE_SIZE,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
    staleTime: 15_000,
  });
}

export function useHouseDepositCounts(houseId: number | null) {
  const enabled = houseId !== null && houseId > 0;

  return useQuery({
    queryKey: queryKeys.houseDepositCounts(houseId ?? 0),
    queryFn: () => landlordDepositApi.counts(houseId as number),
    enabled,
    staleTime: 15_000,
  });
}

export function useDepositDetail(depositId: number | null) {
  return useQuery({
    queryKey: queryKeys.deposit(depositId ?? 0),
    queryFn: () => landlordDepositApi.get(depositId as number),
    enabled: depositId !== null && depositId > 0,
    staleTime: 10_000,
  });
}

export function useDepositActions(houseId: number | null) {
  const queryClient = useQueryClient();
  const id = houseId ?? 0;

  const invalidate = async (depositId?: number) => {
    const tasks = [
      queryClient.invalidateQueries({ queryKey: queryKeys.houseDeposits(id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.house(id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.houseDashboard(id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.houseRooms(id) }),
    ];
    if (depositId !== undefined) {
      tasks.push(
        queryClient.invalidateQueries({
          queryKey: queryKeys.deposit(depositId),
        }),
      );
    }
    await Promise.all(tasks);
  };

  const onError = (error: unknown, action: string, depositId?: number) => {
    const conflict = refreshOnConflict(queryClient, error, id);
    if (conflict && depositId !== undefined) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.deposit(depositId),
      });
    }
    toast.error(
      getErrorMessage(
        error,
        `${action}. Vui lòng thử lại.`,
        `${action} vì khoản cọc hoặc giao dịch liên quan vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`,
      ),
    );
  };

  const create = useMutation({
    mutationFn: (input: CreateHouseDepositInput) =>
      landlordDepositApi.createForHouse(id, input),
    onSuccess: async (deposit) => {
      toast.success("Đã tạo khoản cọc giữ phòng.");
      await Promise.all([
        invalidate(deposit.id),
        queryClient.invalidateQueries({
          queryKey: queryKeys.houseRentalRequests(id),
        }),
      ]);
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, id);
      toast.error(
        getErrorMessage(
          error,
          "Không thể tạo khoản cọc giữ phòng. Vui lòng thử lại.",
          "Không thể tạo khoản cọc giữ phòng vì phòng hoặc lịch xem vừa được cập nhật ở nơi khác. Dữ liệu đã được làm mới, vui lòng chọn lại.",
        ),
      );
    },
  });

  const cancel = useMutation({
    mutationFn: (depositId: number) => landlordDepositApi.cancel(depositId),
    onSuccess: async (_data, depositId) => {
      toast.success("Đã hủy cọc giữ phòng.");
      await invalidate(depositId);
    },
    onError: (error, depositId) =>
      onError(error, "Không thể hủy cọc giữ phòng", depositId),
  });

  const recordCash = useMutation({
    mutationFn: (input: { depositId: number; idempotencyKey: string }) =>
      landlordPaymentApi.createHouseCashPayment(
        id,
        { depositId: input.depositId },
        input.idempotencyKey,
      ),
    onSuccess: async (_data, input) => {
      toast.success("Đã ghi nhận thanh toán tiền mặt cho cọc.");
      await Promise.all([
        invalidate(input.depositId),
        queryClient.invalidateQueries({
          queryKey: queryKeys.housePayments(id),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.houseReceivables(id),
        }),
      ]);
    },
    onError: (error, input) =>
      onError(
        error,
        "Không thể ghi nhận thanh toán tiền mặt cho cọc",
        input.depositId,
      ),
  });

  const forfeit = useMutation({
    mutationFn: (input: {
      depositId: number;
      forfeit: ForfeitDepositInput;
    }) => landlordDepositApi.forfeit(input.depositId, input.forfeit),
    onSuccess: async (_data, input) => {
      toast.success("Đã ghi nhận tịch thu cọc.");
      await invalidate(input.depositId);
    },
    onError: (error, input) =>
      onError(error, "Không thể ghi nhận tịch thu cọc", input.depositId),
  });

  const createTransfer = useMutation({
    mutationFn: (input: {
      depositId: number;
      transfer: CreateRefundTransferInput;
      idempotencyKey: string;
    }) =>
      landlordDepositApi.createRefundTransfer(
        input.depositId,
        input.transfer,
        input.idempotencyKey,
      ),
    onSuccess: async (_data, input) => {
      toast.success("Đã tạo lệnh hoàn cọc.");
      await invalidate(input.depositId);
    },
    onError: (error, input) =>
      onError(error, "Không thể tạo lệnh hoàn cọc", input.depositId),
  });

  const updateTransfer = useMutation({
    mutationFn: (input: {
      depositId: number;
      transferId: number;
      update: UpdateRefundTransferInput;
    }) =>
      landlordDepositApi.updateRefundTransfer(input.transferId, input.update),
    onSuccess: async (_data, input) => {
      toast.success(
        input.update.status === "success"
          ? "Đã xác nhận chuyển tiền hoàn cọc."
          : "Đã đánh dấu lệnh chuyển tiền thất bại.",
      );
      await invalidate(input.depositId);
    },
    onError: (error, input) =>
      onError(error, "Không thể cập nhật lệnh hoàn cọc", input.depositId),
  });

  return {
    create,
    cancel,
    recordCash,
    forfeit,
    createTransfer,
    updateTransfer,
  };
}
