import { createAuthApi } from "@repo/api-client";
import { api } from "./api";

export const {
  login,
  registerLandlord,
  requestRegistrationOtp,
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
} from "@repo/api-client";
