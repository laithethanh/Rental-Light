import { isAxiosError } from "axios";
import type { ApiErrorEnvelope } from "./types";

export interface ApiErrorOptions {
  code?: string;
  details?: unknown;
  requestId?: string;
  retryAfterSeconds?: number;
}

export const DEFAULT_CONFLICT_MESSAGE =
  "Thao tác chưa thể thực hiện vì dữ liệu vừa thay đổi. Vui lòng kiểm tra lại.";

const GENERIC_STATE_CONFLICT_MESSAGES = new Set([
  "Trạng thái hiện tại không cho phép thao tác này.",
  "Dữ liệu xung đột với trạng thái hiện tại.",
  "Dữ liệu đã bị thay đổi bởi người khác, vui lòng tải lại.",
  "Không thể đổi trạng thái phòng lúc này.",
]);

export function isGenericStateConflictMessage(message: string): boolean {
  const normalized = message.trim();

  return (
    normalized === "" ||
    GENERIC_STATE_CONFLICT_MESSAGES.has(normalized) ||
    /^Trạng thái .+ không cho phép thao tác này\.$/.test(normalized)
  );
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;
  readonly requestId?: string;
  readonly retryAfterSeconds?: number;

  constructor(status: number, message: string, options: ApiErrorOptions = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = options.code;
    this.details = options.details;
    this.requestId = options.requestId;
    this.retryAfterSeconds = options.retryAfterSeconds;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

const retryAfterOf = (value: unknown): number | undefined => {
  if (value === undefined || value === null) {
    return undefined;
  }

  const seconds = Number(value);

  return Number.isFinite(seconds) ? seconds : undefined;
};

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (isAxiosError(error)) {
    const body = error.response?.data as ApiErrorEnvelope | undefined;
    const retryAfterSeconds = retryAfterOf(error.response?.headers?.["retry-after"]);

    return new ApiError(error.response?.status ?? 0, body?.message ?? error.message, {
      code: body?.code,
      details: body?.details,
      requestId: body?.requestId,
      retryAfterSeconds,
    });
  }

  if (error instanceof Error) {
    return new ApiError(0, error.message);
  }

  return new ApiError(0, "Đã xảy ra lỗi không xác định.");
}
