import type { QueryClient } from "@tanstack/react-query";
import {
  ApiError,
  extractValidationIssues,
  getApiErrorMessage,
  isGenericStateConflictMessage,
  toApiError,
} from "@repo/api-client";
import { isHouseScopedKey, queryKeys } from "./query-keys";

export { ApiError, extractValidationIssues, getApiErrorMessage, toApiError };

const GENERIC_CONFLICT_MESSAGE =
  "Thao tác chưa thể thực hiện vì dữ liệu vừa thay đổi. Vui lòng kiểm tra lại.";

export interface ParsedApiError {
  status: number;
  code: string | undefined;
  message: string;
  details: unknown;
  requestId: string | undefined;
  retryAfterSeconds: number | undefined;
  fieldErrors: Record<string, string>;
}

export const isConflictError = (error: unknown): boolean => {
  const apiError = toApiError(error);
  return apiError.status === 409;
};

export const isForbiddenError = (error: unknown): boolean => {
  const apiError = toApiError(error);
  return apiError.status === 403;
};

export const isNotFoundError = (error: unknown): boolean => {
  const apiError = toApiError(error);
  return apiError.status === 404;
};

export const isUnauthorizedError = (error: unknown): boolean => {
  const apiError = toApiError(error);
  return apiError.status === 401;
};

export const isValidationError = (error: unknown): boolean => {
  const apiError = toApiError(error);
  return apiError.code === "VALIDATION_ERROR";
};

export const getFieldErrors = (error: unknown): Record<string, string> => {
  const issues = extractValidationIssues(error);
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    if (fieldErrors[issue.path] === undefined) {
      fieldErrors[issue.path] = issue.message;
    }
  }
  return fieldErrors;
};

export const getErrorMessage = (
  error: unknown,
  fallback = "Đã xảy ra lỗi, vui lòng thử lại.",
  conflictFallback?: string,
): string => {
  if (isConflictError(error)) {
    const apiError = toApiError(error);
    const message = apiError.message.trim();
    if (!isGenericStateConflictMessage(message)) return message;
    return conflictFallback ?? GENERIC_CONFLICT_MESSAGE;
  }
  if (isForbiddenError(error)) {
    const apiError = toApiError(error);
    return apiError.message.trim() !== ""
      ? apiError.message
      : "Bạn không có quyền thực hiện thao tác này.";
  }
  if (isNotFoundError(error)) {
    const apiError = toApiError(error);
    return apiError.message.trim() !== ""
      ? apiError.message
      : "Không tìm thấy dữ liệu.";
  }
  return getApiErrorMessage(error, fallback);
};

export const getActionErrorMessage = (
  error: unknown,
  action: string,
  subject = "dữ liệu liên quan",
): string =>
  getErrorMessage(
    error,
    `${action}. Vui lòng thử lại.`,
    `${action} vì ${subject} vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`,
  );

export const getErrorTitle = (error: unknown): string => {
  if (isForbiddenError(error)) return "Không có quyền truy cập";
  if (isNotFoundError(error)) return "Không tìm thấy dữ liệu";
  if (isConflictError(error)) return "Dữ liệu đã thay đổi";
  if (isUnauthorizedError(error)) return "Phiên đăng nhập đã hết hạn";
  return "Không thể tải dữ liệu";
};

export const parseApiError = (error: unknown): ParsedApiError => {
  const apiError = toApiError(error);
  return {
    status: apiError.status,
    code: apiError.code,
    message: getErrorMessage(error),
    details: apiError.details,
    requestId: apiError.requestId,
    retryAfterSeconds: apiError.retryAfterSeconds,
    fieldErrors: getFieldErrors(error),
  };
};

/**
 * Handles the standard 409 flow: refresh every house-scoped query so the UI
 * shows the latest version before the user retries. Call from mutation
 * onError handlers.
 */
export const refreshOnConflict = (
  queryClient: QueryClient,
  error: unknown,
  houseId?: number | null,
): boolean => {
  if (!isConflictError(error)) return false;

  if (houseId !== undefined && houseId !== null) {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.house(houseId),
    });
  }
  void queryClient.invalidateQueries({
    predicate: (query) => isHouseScopedKey(query.queryKey),
  });
  return true;
};
