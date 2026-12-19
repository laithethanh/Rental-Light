import type { RentalRequestStatus } from "@repo/types";
import { toast } from "@repo/ui";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { getErrorMessage, refreshOnConflict } from "../lib/errors";
import { landlordRentalRequestApi } from "../lib/lease-api";
import { queryKeys } from "../lib/query-keys";

const PAGE_SIZE = 20;
const COUNT_LIMIT = 50;

export interface RentalRequestListFilters {
  status?: RentalRequestStatus;
  from?: string;
  to?: string;
}

export function useHouseRentalRequests(
  houseId: number | null,
  filters: RentalRequestListFilters,
) {
  const enabled = houseId !== null && houseId > 0;

  return useInfiniteQuery({
    queryKey: queryKeys.houseRentalRequests(houseId ?? 0, {
      status: filters.status,
      from: filters.from,
      to: filters.to,
    }),
    queryFn: ({ pageParam }) =>
      landlordRentalRequestApi.list(houseId as number, {
        status: filters.status,
        from: filters.from,
        to: filters.to,
        cursor: pageParam ?? undefined,
        limit: PAGE_SIZE,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
    staleTime: 15_000,
  });
}

export function usePendingRentalRequestCount(houseId: number | null) {
  const enabled = houseId !== null && houseId > 0;

  return useQuery({
    queryKey: queryKeys.houseRentalRequestCount(houseId ?? 0),
    queryFn: () =>
      landlordRentalRequestApi.list(houseId as number, {
        status: "pending",
        limit: COUNT_LIMIT,
      }),
    enabled,
    staleTime: 30_000,
    select: (page) => ({
      count: page.items.length,
      hasMore: page.nextCursor !== null,
    }),
  });
}

export function useRentalRequestActions(houseId: number | null) {
  const queryClient = useQueryClient();
  const id = houseId ?? 0;

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.houseRentalRequests(id),
      }),
      queryClient.invalidateQueries({ queryKey: queryKeys.house(id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.houseDashboard(id) }),
    ]);
  };

  const onError = (error: unknown) => {
    const conflict = refreshOnConflict(queryClient, error, id);
    toast.error(
      conflict
        ? "Yêu cầu đã được xử lý trước đó. Danh sách đã được làm mới."
        : getErrorMessage(error),
    );
  };

  const confirm = useMutation({
    mutationFn: (requestId: number) =>
      landlordRentalRequestApi.confirm(requestId),
    onSuccess: async () => {
      toast.success("Đã xác nhận lịch xem phòng.");
      await invalidate();
    },
    onError,
  });

  const reject = useMutation({
    mutationFn: (input: { requestId: number; reason: string }) =>
      landlordRentalRequestApi.reject(input.requestId, input.reason),
    onSuccess: async () => {
      toast.success("Đã từ chối yêu cầu xem phòng.");
      await invalidate();
    },
    onError,
  });

  const markViewed = useMutation({
    mutationFn: (requestId: number) =>
      landlordRentalRequestApi.markViewed(requestId),
    onSuccess: async () => {
      toast.success("Đã đánh dấu khách đã xem phòng.");
      await invalidate();
    },
    onError,
  });

  const markNoShow = useMutation({
    mutationFn: (requestId: number) =>
      landlordRentalRequestApi.markNoShow(requestId),
    onSuccess: async () => {
      toast.success("Đã đánh dấu khách không đến.");
      await invalidate();
    },
    onError,
  });

  const acceptOccupant = useMutation({
    mutationFn: (requestId: number) =>
      landlordRentalRequestApi.acceptOccupant(requestId),
    onSuccess: async (result) => {
      toast.success("Đã thêm khách vào hợp đồng đang hiệu lực.");
      await Promise.all([
        invalidate(),
        queryClient.invalidateQueries({ queryKey: queryKeys.contracts() }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.contract(result.contractId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.contractOccupants(result.contractId),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.houseRooms(id) }),
      ]);
    },
    onError,
  });

  return { confirm, reject, markViewed, markNoShow, acceptOccupant };
}
