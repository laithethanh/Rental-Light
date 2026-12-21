import {
  ApiError,
  getApiErrorMessage,
  isGenericStateConflictMessage,
} from "@repo/api-client";
import type { AdminListingDetail } from "@repo/api-client";
import type { MyListing } from "@repo/types";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { listingApi } from "./listing-api";
import { adminKeys } from "./query-keys";

const LISTING_MODERATION_ERROR_MESSAGES: Record<string, string> = {
  LISTING_INVALID_STATE:
    "Tin đăng đã thay đổi trạng thái. Đang tải lại dữ liệu mới nhất.",
  LISTING_NOT_FOUND: "Không tìm thấy tin đăng.",
  REASON_REQUIRED: "Vui lòng nhập lý do từ chối.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
};

export function getListingModerationErrorCode(
  error: unknown,
): string | undefined {
  return error instanceof ApiError ? error.code : undefined;
}

export function getListingModerationErrorMessage(error: unknown): string {
  const code = getListingModerationErrorCode(error);
  const mappedMessage =
    code !== undefined ? LISTING_MODERATION_ERROR_MESSAGES[code] : undefined;

  if (
    mappedMessage !== undefined &&
    !(
      error instanceof ApiError &&
      error.status === 409 &&
      !isGenericStateConflictMessage(error.message)
    )
  ) {
    return mappedMessage;
  }

  if (error instanceof ApiError && error.status === 403) {
    return "Bạn không có quyền thực hiện thao tác này.";
  }

  return getApiErrorMessage(
    error,
    "Không thể cập nhật trạng thái tin đăng. Vui lòng thử lại.",
    {
      conflictFallback:
        "Không thể cập nhật trạng thái tin đăng vì tin đăng này vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
    },
  );
}

export function shouldRefetchListingOnError(error: unknown): boolean {
  const code = getListingModerationErrorCode(error);

  if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
    return true;
  }

  return code === "LISTING_INVALID_STATE" || code === "LISTING_NOT_FOUND";
}

export function invalidateListingQueries(
  queryClient: QueryClient,
  listingId?: number,
): void {
  void queryClient.invalidateQueries({ queryKey: ["admin", "listings"] });

  if (listingId !== undefined) {
    void queryClient.invalidateQueries({ queryKey: adminKeys.listing(listingId) });
  }

  void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
}

function useListingModerationMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<MyListing>,
  getListingId: (variables: TVariables) => number,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (listing, variables) => {
      const listingId = getListingId(variables);

      queryClient.setQueryData<AdminListingDetail>(
        adminKeys.listing(listingId),
        (current) =>
          current === undefined ? current : { ...current, ...listing },
      );
      invalidateListingQueries(queryClient, listingId);
    },
    onError: (error, variables) => {
      if (shouldRefetchListingOnError(error)) {
        invalidateListingQueries(queryClient, getListingId(variables));
      }
    },
  });
}

export function useApproveListingMutation() {
  return useListingModerationMutation(
    ({ listingId }: { listingId: number }) => listingApi.approve(listingId),
    ({ listingId }) => listingId,
  );
}

export function useRejectListingMutation() {
  return useListingModerationMutation(
    ({ listingId, reason }: { listingId: number; reason: string }) =>
      listingApi.reject(listingId, reason),
    ({ listingId }) => listingId,
  );
}

export function useHideListingMutation() {
  return useListingModerationMutation(
    ({ listingId, reason }: { listingId: number; reason?: string }) =>
      listingApi.adminHide(listingId, reason),
    ({ listingId }) => listingId,
  );
}

export function useRestoreListingMutation() {
  return useListingModerationMutation(
    ({ listingId }: { listingId: number }) => listingApi.adminRestore(listingId),
    ({ listingId }) => listingId,
  );
}
