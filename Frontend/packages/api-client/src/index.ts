export { createApiClient, DEFAULT_API_BASE_URL } from "./client";
export type { ApiClient, CreateApiClientOptions } from "./client";
export { ApiError, toApiError } from "./errors";
export type { ApiErrorOptions } from "./errors";
export {
  createAuthApi,
  extractValidationIssues,
  formatRetryAfter,
  getApiErrorMessage,
} from "./auth";
export type {
  AuthApi,
  AuthOtpChannel,
  AuthTokens,
  AuthUser,
  LoginPayload,
  LoginResult,
  PasswordResetOtpResult,
  RegisterTenantPayload,
  RegisteredTenant,
  RegistrationOtpResult,
  RequestPasswordResetPayload,
  RequestRegistrationOtpPayload,
  ResetPasswordPayload,
  ValidationIssue,
} from "./auth";
export {
  authStore,
  clearAuth,
  getAccessToken,
  setAccessToken,
} from "./auth-store";
export type { AuthState } from "./auth-store";
export type {
  ApiEnvelope,
  ApiErrorEnvelope,
  ApiRequestConfig,
  ApiSuccessEnvelope,
  PaginatedResult,
  Pagination,
} from "./types";
