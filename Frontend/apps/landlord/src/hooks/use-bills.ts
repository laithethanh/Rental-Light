import type {
  BillStatus,
  CancelBillInput,
  CreateAdhocBillInput,
  GenerateBillsInput,
  MeterReadingInput,
  UpdateBillInput,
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
import { queryKeys } from "../lib/query-keys";

const PAGE_SIZE = 20;

export interface BillListFilters {
  status?: BillStatus;
  contractId?: number;
  month?: number;
  year?: number;
}

export interface SaveReadingsVariables {
  month: number;
  year: number;
  readings: Array<MeterReadingInput & { roomId: number }>;
}

export function useHouseBills(
  houseId: number | null,
  filters: BillListFilters,
) {
  const enabled = houseId !== null && houseId > 0;

  return useInfiniteQuery({
    queryKey: queryKeys.houseBills(houseId ?? 0, {
      status: filters.status ?? null,
      contractId: filters.contractId ?? null,
      month: filters.month ?? null,
      year: filters.year ?? null,
    }),
    queryFn: ({ pageParam }) =>
      landlordBillsApi.listHouseBills(houseId as number, {
        page: pageParam,
        limit: PAGE_SIZE,
        ...(filters.status === undefined ? {} : { status: filters.status }),
        ...(filters.contractId === undefined
          ? {}
          : { contractId: filters.contractId }),
        ...(filters.month === undefined ? {} : { month: filters.month }),
        ...(filters.year === undefined ? {} : { year: filters.year }),
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const pagination = lastPage.pagination;
      if (pagination === null) return undefined;
      return pagination.page < pagination.totalPages
        ? pagination.page + 1
        : undefined;
    },
    enabled,
    staleTime: 15_000,
  });
}

export function useBillDetail(billId: number | null) {
  return useQuery({
    queryKey: queryKeys.bill(billId ?? 0),
    queryFn: () => landlordBillsApi.getBill(billId as number),
    enabled: billId !== null && billId > 0,
    staleTime: 10_000,
  });
}

export function useBillPayments(billId: number | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.billPayments(billId ?? 0),
    queryFn: () =>
      landlordBillsApi.listBillPayments(billId as number, { limit: 50 }),
    enabled: enabled && billId !== null && billId > 0,
    staleTime: 20_000,
  });
}

export function useBillActions(houseId: number | null) {
  const queryClient = useQueryClient();
  const id = houseId ?? 0;

  const invalidate = async (billId?: number) => {
    const tasks = [
      queryClient.invalidateQueries({ queryKey: queryKeys.houseBills(id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.houseDashboard(id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.house(id) }),
    ];

    if (billId !== undefined) {
      tasks.push(
        queryClient.invalidateQueries({
          queryKey: queryKeys.bill(billId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.billPayments(billId),
        }),
      );
    }

    await Promise.all(tasks);
  };

  const onError = (error: unknown, action: string, billId?: number) => {
    const conflict = refreshOnConflict(queryClient, error, id);
    if (conflict && billId !== undefined) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.bill(billId),
      });
    }
    toast.error(
      getErrorMessage(
        error,
        `${action}. Vui lòng thử lại.`,
        `${action} vì dữ liệu hóa đơn vừa được thay đổi ở nơi khác. Danh sách đã được làm mới, vui lòng kiểm tra lại.`,
      ),
    );
  };

  const generateBills = useMutation({
    mutationFn: (input: GenerateBillsInput) =>
      landlordBillsApi.generateBills(id, input),
    onSuccess: async () => {
      await invalidate();
    },
    onError: (error) => onError(error, "Không thể lập hóa đơn"),
  });

  const saveReadings = useMutation({
    mutationFn: (variables: SaveReadingsVariables) =>
      landlordBillsApi.bulkUpsertReadings(id, {
        month: variables.month,
        year: variables.year,
        readings: variables.readings,
      }),
    onSuccess: async (readings) => {
      toast.success(
        readings.length > 1
          ? `Đã lưu chỉ số cho ${readings.length} phòng.`
          : "Đã lưu chỉ số.",
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.houseMeterReadings(id),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.houseDashboard(id) }),
      ]);
    },
    onError: (error) =>
      onError(error, "Không thể lưu chỉ số điện nước"),
  });

  const updateBill = useMutation({
    mutationFn: (variables: { billId: number; input: UpdateBillInput }) =>
      landlordBillsApi.updateBill(variables.billId, variables.input),
    onSuccess: async (_data, variables) => {
      toast.success("Đã cập nhật hóa đơn.");
      await invalidate(variables.billId);
    },
    onError: (error, variables) =>
      onError(error, "Không thể cập nhật hóa đơn", variables.billId),
  });

  const issueBill = useMutation({
    mutationFn: (billId: number) => landlordBillsApi.issueBill(billId),
    onSuccess: async (data) => {
      toast.success(`Đã phát hành hóa đơn ${data.bill.billCode}.`);
      await invalidate(data.bill.id);
    },
    onError: (error, billId) =>
      onError(error, "Không thể phát hành hóa đơn", billId),
  });

  const issueSelected = useMutation({
    mutationFn: (billIds: number[]) =>
      landlordBillsApi.issueHouseBills(id, { billIds }),
    onSuccess: async (result) => {
      if (result.skipped.length === 0) {
        toast.success(`Đã phát hành ${result.issued.length} hóa đơn.`);
      } else {
        toast.success(
          `Đã phát hành ${result.issued.length} hóa đơn, bỏ qua ${result.skipped.length}.`,
        );
      }
      await invalidate();
    },
    onError: (error) =>
      onError(error, "Không thể phát hành các hóa đơn đã chọn"),
  });

  const cancelBill = useMutation({
    mutationFn: (variables: { billId: number; input?: CancelBillInput }) =>
      landlordBillsApi.cancelBill(variables.billId, variables.input ?? {}),
    onSuccess: async (data) => {
      toast.success(`Đã hủy hóa đơn ${data.bill.billCode}.`);
      await invalidate(data.bill.id);
    },
    onError: (error, variables) =>
      onError(error, "Không thể hủy hóa đơn", variables.billId),
  });

  const createAdhocBill = useMutation({
    mutationFn: (variables: {
      contractId: number;
      input: CreateAdhocBillInput;
    }) => landlordBillsApi.createAdhocBill(variables.contractId, variables.input),
    onSuccess: async (data) => {
      toast.success(`Đã tạo hóa đơn ${data.bill.billCode}.`);
      await invalidate(data.bill.id);
    },
    onError: (error) =>
      onError(error, "Không thể tạo hóa đơn phát sinh"),
  });

  return {
    generateBills,
    saveReadings,
    updateBill,
    issueBill,
    issueSelected,
    cancelBill,
    createAdhocBill,
    invalidate,
  };
}
