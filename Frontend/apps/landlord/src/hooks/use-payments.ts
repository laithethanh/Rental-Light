import type {
  Bill,
  CashBillPaymentInput,
  PaymentStatus,
  RejectPaymentInput,
} from "@repo/types";
import { toast } from "@repo/ui";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { getErrorMessage, refreshOnConflict } from "../lib/errors";
import { landlordBillsApi } from "../lib/billing-api";
import { landlordConsoleApi } from "../lib/landlord-console-api";
import { landlordPaymentApi } from "../lib/payment-api";
import { queryKeys } from "../lib/query-keys";

const PAGE_SIZE = 20;
const OPEN_BILL_STATUSES = ["unpaid", "partial", "overdue"] as const;

export interface PaymentListFilters {
  status?: PaymentStatus;
}

export function useHouseReceivables(houseId: number | null) {
  const enabled = houseId !== null && houseId > 0;

  return useInfiniteQuery({
    queryKey: queryKeys.houseReceivables(houseId ?? 0),
    queryFn: ({ pageParam }) =>
      landlordConsoleApi.listHouseReceivables(houseId as number, {
        page: pageParam,
        limit: PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page * lastPage.limit < lastPage.contractCount
        ? lastPage.page + 1
        : undefined,
    enabled,
    staleTime: 15_000,
  });
}

export function useHousePayments(
  houseId: number | null,
  filters: PaymentListFilters,
) {
  const enabled = houseId !== null && houseId > 0;

  return useInfiniteQuery({
    queryKey: queryKeys.housePayments(houseId ?? 0, {
      status: filters.status ?? null,
    }),
    queryFn: ({ pageParam }) =>
      landlordConsoleApi.listHousePayments(houseId as number, {
        cursor: pageParam ?? undefined,
        limit: PAGE_SIZE,
        ...(filters.status === undefined ? {} : { status: filters.status }),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
    staleTime: 15_000,
  });
}

export function usePaymentDetail(paymentId: number | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.payment(paymentId ?? 0),
    queryFn: () => landlordPaymentApi.get(paymentId as number),
    enabled: enabled && paymentId !== null && paymentId > 0,
    staleTime: 10_000,
  });
}

export function usePaymentReceipt(paymentId: number | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.paymentReceipt(paymentId ?? 0),
    queryFn: () => landlordPaymentApi.getReceipt(paymentId as number),
    enabled: enabled && paymentId !== null && paymentId > 0,
    staleTime: 30_000,
  });
}

export function useContractOpenBills(
  houseId: number | null,
  contractId: number | null,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.contractOpenBills(houseId ?? 0, contractId ?? 0),
    queryFn: async (): Promise<Bill[]> => {
      const responses = await Promise.all(
        OPEN_BILL_STATUSES.map((status) =>
          landlordBillsApi.listHouseBills(houseId as number, {
            status,
            page: 1,
            limit: 100,
          }),
        ),
      );

      const unique = new Map<number, Bill>();
      for (const response of responses) {
        for (const bill of response.data) {
          if (bill.contractId === contractId) unique.set(bill.id, bill);
        }
      }

      return [...unique.values()].sort(
        (a, b) =>
          new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime(),
      );
    },
    enabled:
      enabled &&
      houseId !== null &&
      houseId > 0 &&
      contractId !== null &&
      contractId > 0,
    staleTime: 10_000,
  });
}

export function usePaymentActions(houseId: number | null) {
  const queryClient = useQueryClient();
  const id = houseId ?? 0;

  const invalidate = async (paymentId?: number) => {
    const tasks = [
      queryClient.invalidateQueries({ queryKey: queryKeys.house(id) }),
      queryClient.invalidateQueries({ queryKey: ["landlord", "bill"] }),
    ];
    if (paymentId !== undefined) {
      tasks.push(
        queryClient.invalidateQueries({
          queryKey: queryKeys.payment(paymentId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.paymentReceipt(paymentId),
        }),
      );
    }
    await Promise.all(tasks);
  };

  const onError = (
    error: unknown,
    action: string,
    paymentId?: number,
  ) => {
    const conflict = refreshOnConflict(queryClient, error, id);
    if (conflict && paymentId !== undefined) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.payment(paymentId),
      });
    }
    toast.error(
      getErrorMessage(
        error,
        `${action}. Vui lòng thử lại.`,
        `${action} vì giao dịch thanh toán hoặc hóa đơn liên quan vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`,
      ),
    );
  };

  const confirm = useMutation({
    mutationFn: (paymentId: number) => landlordPaymentApi.confirm(paymentId),
    onSuccess: async (_data, paymentId) => {
      toast.success("Đã xác nhận thanh toán.");
      await invalidate(paymentId);
    },
    onError: (error, paymentId) =>
      onError(error, "Không thể xác nhận thanh toán", paymentId),
  });

  const reject = useMutation({
    mutationFn: (variables: { paymentId: number; input: RejectPaymentInput }) =>
      landlordPaymentApi.reject(variables.paymentId, variables.input),
    onSuccess: async (_data, variables) => {
      toast.success("Đã từ chối thanh toán.");
      await invalidate(variables.paymentId);
    },
    onError: (error, variables) =>
      onError(
        error,
        "Không thể từ chối thanh toán",
        variables.paymentId,
      ),
  });

  const cancel = useMutation({
    mutationFn: (paymentId: number) => landlordPaymentApi.cancel(paymentId),
    onSuccess: async (_data, paymentId) => {
      toast.success("Đã hủy giao dịch.");
      await invalidate(paymentId);
    },
    onError: (error, paymentId) =>
      onError(error, "Không thể hủy giao dịch thanh toán", paymentId),
  });

  return { confirm, reject, cancel, invalidate };
}

export function useCashPayment(houseId: number | null) {
  const queryClient = useQueryClient();
  const id = houseId ?? 0;

  const mutation = useMutation({
    mutationFn: (variables: {
      billId: number;
      input: CashBillPaymentInput;
      idempotencyKey: string;
    }) =>
      landlordPaymentApi.createBillCashPayment(
        variables.billId,
        variables.input,
        variables.idempotencyKey,
      ),
    onSuccess: async () => {
      toast.success("Đã ghi nhận thanh toán tiền mặt.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.house(id) }),
        queryClient.invalidateQueries({ queryKey: ["landlord", "bill"] }),
      ]);
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, id);
      toast.error(
        getErrorMessage(
          error,
          "Không thể ghi nhận thanh toán tiền mặt. Vui lòng thử lại.",
          "Không thể ghi nhận thanh toán tiền mặt vì hóa đơn hoặc giao dịch vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  return mutation;
}
