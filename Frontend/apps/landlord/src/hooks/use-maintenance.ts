import type {
  AssignMaintenanceRequestInput,
  ChargeMaintenanceToTenantInput,
  MaintenancePriority,
  MaintenanceStatus,
  UpdateMaintenanceStatusInput,
} from "@repo/types";
import { toast } from "@repo/ui";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { getErrorMessage, refreshOnConflict } from "../lib/errors";
import { maintenanceApi } from "../lib/maintenance-api";
import { queryKeys } from "../lib/query-keys";

const PAGE_SIZE = 20;

export interface MaintenanceListFilters {
  status?: MaintenanceStatus;
  priority?: MaintenancePriority;
}

export function useHouseMaintenanceRequests(
  houseId: number | null,
  filters: MaintenanceListFilters,
) {
  const enabled = houseId !== null && houseId > 0;

  return useInfiniteQuery({
    queryKey: queryKeys.houseMaintenance(houseId ?? 0, {
      status: filters.status ?? null,
      priority: filters.priority ?? null,
    }),
    queryFn: ({ pageParam }) =>
      maintenanceApi.listHouse(houseId as number, {
        page: pageParam,
        limit: PAGE_SIZE,
        ...(filters.status === undefined ? {} : { status: filters.status }),
        ...(filters.priority === undefined
          ? {}
          : { priority: filters.priority }),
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

export function useMaintenanceDetail(requestId: number | null) {
  return useQuery({
    queryKey: queryKeys.maintenance(requestId ?? 0),
    queryFn: () => maintenanceApi.get(requestId as number),
    enabled: requestId !== null && requestId > 0,
    staleTime: 10_000,
  });
}

export function useMaintenanceActions(houseId: number | null) {
  const queryClient = useQueryClient();
  const id = houseId ?? 0;

  const invalidate = async (requestId?: number, billId?: number) => {
    const tasks = [
      queryClient.invalidateQueries({
        queryKey: queryKeys.houseResourceList(id, "maintenance"),
      }),
      queryClient.invalidateQueries({ queryKey: queryKeys.houseDashboard(id) }),
    ];
    if (requestId !== undefined) {
      tasks.push(
        queryClient.invalidateQueries({
          queryKey: queryKeys.maintenance(requestId),
        }),
      );
    }
    if (billId !== undefined) {
      tasks.push(
        queryClient.invalidateQueries({
          queryKey: queryKeys.houseBills(id),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.bill(billId) }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.houseReceivables(id),
        }),
      );
    }
    await Promise.all(tasks);
  };

  const onError = (
    error: unknown,
    action: string,
    requestId?: number,
  ) => {
    const conflict = refreshOnConflict(queryClient, error, id);
    if (conflict && requestId !== undefined) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.maintenance(requestId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.houseResourceList(id, "maintenance"),
      });
    }
    toast.error(
      getErrorMessage(
        error,
        `${action}. Vui lòng thử lại.`,
        `${action} vì yêu cầu bảo trì hoặc hóa đơn liên quan vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`,
      ),
    );
  };

  const assign = useMutation({
    mutationFn: (variables: {
      requestId: number;
      input: AssignMaintenanceRequestInput;
    }) => maintenanceApi.assign(variables.requestId, variables.input),
    onSuccess: async (_data, variables) => {
      toast.success("Đã phân công người xử lý.");
      await invalidate(variables.requestId);
    },
    onError: (error, variables) =>
      onError(
        error,
        "Không thể phân công người xử lý",
        variables.requestId,
      ),
  });

  const updateStatus = useMutation({
    mutationFn: (variables: {
      requestId: number;
      input: UpdateMaintenanceStatusInput;
    }) => maintenanceApi.updateStatus(variables.requestId, variables.input),
    onSuccess: async (_data, variables) => {
      const label =
        variables.input.status === "processing"
          ? "Đã bắt đầu xử lý yêu cầu."
          : variables.input.status === "fixed"
            ? "Đã đánh dấu sửa xong."
            : "Đã từ chối yêu cầu.";
      toast.success(label);
      await invalidate(variables.requestId);
    },
    onError: (error, variables) => {
      const action =
        variables.input.status === "processing"
          ? "Không thể bắt đầu xử lý yêu cầu bảo trì"
          : variables.input.status === "fixed"
            ? "Không thể đánh dấu yêu cầu bảo trì đã sửa xong"
            : "Không thể từ chối yêu cầu bảo trì";
      onError(error, action, variables.requestId);
    },
  });

  const addComment = useMutation({
    mutationFn: (variables: { requestId: number; message: string }) =>
      maintenanceApi.addComment(variables.requestId, variables.message),
    onSuccess: async (_data, variables) => {
      await invalidate(variables.requestId);
    },
    onError: (error, variables) =>
      onError(
        error,
        "Không thể gửi bình luận cho yêu cầu bảo trì",
        variables.requestId,
      ),
  });

  const addImages = useMutation({
    mutationFn: (variables: { requestId: number; imageMediaIds: number[] }) =>
      maintenanceApi.addImages(variables.requestId, variables.imageMediaIds),
    onSuccess: async (_data, variables) => {
      toast.success("Đã thêm ảnh vào yêu cầu.");
      await invalidate(variables.requestId);
    },
    onError: (error, variables) =>
      onError(
        error,
        "Không thể thêm ảnh vào yêu cầu bảo trì",
        variables.requestId,
      ),
  });

  const chargeToTenant = useMutation({
    mutationFn: (variables: {
      requestId: number;
      input: ChargeMaintenanceToTenantInput;
    }) => maintenanceApi.chargeToTenant(variables.requestId, variables.input),
    onSuccess: async (data, variables) => {
      toast.success(
        data.created
          ? `Đã lập hóa đơn ${data.bill.billCode} cho người thuê.`
          : `Hóa đơn ${data.bill.billCode} đã được lập trước đó.`,
      );
      await invalidate(variables.requestId, data.bill.id);
    },
    onError: (error, variables) =>
      onError(
        error,
        "Không thể lập hóa đơn chi phí bảo trì cho người thuê",
        variables.requestId,
      ),
  });

  return { assign, updateStatus, addComment, addImages, chargeToTenant };
}
