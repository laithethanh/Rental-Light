import { createAuthApi } from "@repo/api-client";
import { api } from "./api";

export const {
  changePassword,
  login,
  logoutAll,
  requestRegistrationOtp,
  registerTenant,
  requestPasswordReset,
  resetPassword,
} = createAuthApi(api);

export {
  extractValidationIssues,
  formatRetryAfter,
  getApiErrorMessage,
  PASSWORD_RESET_OTP_PURPOSE,
  readOtpDevCode,
  resolveOtpSentAt,
  writeOtpCooldown,
} from "@repo/api-client";
export type {
  AuthTokens,
  AuthUser,
  ChangePasswordPayload,
  ChangePasswordResult,
  LoginPayload,
  LoginResult,
  PasswordResetOtpResult,
  RegisterTenantPayload,
  RegisteredTenant,
  RegistrationOtpResult,
  RequestPasswordResetPayload,
  RequestRegistrationOtpPayload,
  ResetPasswordPayload,
} from "@repo/api-client";
