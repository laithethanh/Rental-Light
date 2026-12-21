import { ApiError, getApiErrorMessage } from "@repo/api-client";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { adminKeys } from "./query-keys";
import { subscriptionApi } from "./subscription-api";

export const SUBSCRIPTION_NOT_FOUND_MESSAGE =
  "Không tìm thấy phí quản lý của nhà này. Danh sách có thể đã thay đổi.";

export function isSubscriptionNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && error.code === "SUBSCRIPTION_NOT_FOUND";
}

export function getSubscriptionSyncErrorMessage(error: unknown): string {
  return getApiErrorMessage(
    error,
    "Không thể đồng bộ kỳ phí. Vui lòng thử lại.",
    {
      conflictFallback:
        "Không thể đồng bộ kỳ phí vì dữ liệu phí quản lý vừa thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
    },
  );
}

export function invalidateSubscriptionQueries(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({
    queryKey: adminKeys.subscriptions({}).slice(0, 2),
  });
  void queryClient.invalidateQueries({
    queryKey: adminKeys.subscription(0).slice(0, 2),
  });
  void queryClient.invalidateQueries({
    queryKey: adminKeys.subscriptionInvoices({}).slice(0, 2),
  });
  void queryClient.invalidateQueries({
    queryKey: adminKeys.dashboard({}).slice(0, 2),
  });
}

export function useSyncSubscriptionsMutation() {
  const queryClient = useQueryClient();

  return useMutation<{ synced: number }, Error, number | undefined>({
    mutationFn: (houseId) => subscriptionApi.sync(houseId),
    onSuccess: () => {
      invalidateSubscriptionQueries(queryClient);
    },
  });
}
