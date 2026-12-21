import {
  getApiErrorMessage,
  isGenericStateConflictMessage,
  toApiError,
} from "@repo/api-client";

export { getApiErrorMessage, toApiError };

export const DEFAULT_CONFLICT_MESSAGE =
  "Thao tác chưa thể thực hiện vì dữ liệu vừa thay đổi. Vui lòng tải lại để xem trạng thái mới nhất.";

export const getTenantErrorMessage = (
  error: unknown,
  fallback = "Đã xảy ra lỗi, vui lòng thử lại.",
  conflictFallback?: string,
): string => {
  const apiError = toApiError(error);

  if (apiError.status === 409) {
    const message = apiError.message.trim();

    if (!isGenericStateConflictMessage(message)) {
      return message;
    }

    return conflictFallback ?? DEFAULT_CONFLICT_MESSAGE;
  }

  return getApiErrorMessage(error, fallback);
};

export const getActionErrorMessage = (
  error: unknown,
  action: string,
  subject = "dữ liệu liên quan",
): string =>
  getTenantErrorMessage(
    error,
    `${action}. Vui lòng thử lại.`,
    `${action} vì ${subject} không còn ở trạng thái phù hợp hoặc vừa được cập nhật ở nơi khác. Vui lòng tải lại để xem thông tin mới nhất.`,
  );
