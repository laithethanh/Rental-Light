import {
  ApiError,
  getApiErrorMessage,
  isGenericStateConflictMessage,
} from "@repo/api-client";
import type { PaginatedResult } from "@repo/api-client";
import type { AdminReview } from "@repo/types";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { supportApi } from "./support-api";

export type ReviewModerationStatus = "visible" | "hidden";

export interface ModerateReviewVariables {
  reviewId: number;
  status: ReviewModerationStatus;
}

const REVIEW_MUTATION_ERROR_MESSAGES: Record<string, string> = {
  STATE_CONFLICT:
    "Đánh giá đã được người khác thay đổi. Đang tải lại dữ liệu mới nhất.",
  REVIEW_NOT_FOUND: "Không tìm thấy đánh giá.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
};

export function getReviewErrorCode(error: unknown): string | undefined {
  return error instanceof ApiError ? error.code : undefined;
}

export function getReviewMutationErrorMessage(error: unknown): string {
  const code = getReviewErrorCode(error);
  const mappedMessage =
    code !== undefined ? REVIEW_MUTATION_ERROR_MESSAGES[code] : undefined;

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
    "Không thể cập nhật trạng thái đánh giá. Vui lòng thử lại.",
    {
      conflictFallback:
        "Không thể cập nhật trạng thái đánh giá vì đánh giá này vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
    },
  );
}

export function shouldRefetchReviewOnError(error: unknown): boolean {
  const code = getReviewErrorCode(error);

  if (
    error instanceof ApiError &&
    (error.status === 404 || error.status === 409)
  ) {
    return true;
  }

  return code === "STATE_CONFLICT" || code === "REVIEW_NOT_FOUND";
}

export function invalidateReviewQueries(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: ["admin", "reviews"] });
  void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
}

export function useModerateReviewMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ reviewId, status }: ModerateReviewVariables) =>
      supportApi.moderateReview(reviewId, status),
    onSuccess: (review) => {
      queryClient.setQueriesData<PaginatedResult<AdminReview>>(
        { queryKey: ["admin", "reviews"] },
        (current) => {
          if (current === undefined) return current;

          return {
            ...current,
            data: current.data.map((item) =>
              item.id === review.id ? review : item,
            ),
          };
        },
      );
      invalidateReviewQueries(queryClient);
    },
    onError: (error) => {
      if (shouldRefetchReviewOnError(error)) {
        invalidateReviewQueries(queryClient);
      }
    },
  });
}
