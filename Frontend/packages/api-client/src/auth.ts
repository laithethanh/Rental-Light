import type { ApiClient } from "./client";
import {
  ApiError,
  DEFAULT_CONFLICT_MESSAGE,
  isGenericStateConflictMessage,
} from "./errors";

export type AuthOtpChannel = "sms" | "email";

export interface AuthUser {
  id: number;
  fullName: string;
  phone: string | null;
  email: string | null;
  avatar: string | null;
  status: string;
  phoneVerifiedAt: string | null;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
}

export interface LoginPayload {
  identifier: string;
  password: string;
  turnstileToken?: string;
}

export interface LoginResult {
  user: AuthUser;
  roles: string[];
  tokens: AuthTokens;
}

export interface RequestRegistrationOtpPayload {
  channel: AuthOtpChannel;
  phone: string;
  email: string;
  turnstileToken?: string;
}

export interface RegistrationOtpResult {
  channel: AuthOtpChannel;
  targetMasked: string;
  expiresIn: number;
  resendAfter: number;
  devCode?: string;
}

export interface RegisterTenantPayload {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
  otpCode: string;
  otpChannel: AuthOtpChannel;
}

export interface RegisteredTenant {
  user: AuthUser;
  roles: string[];
}

export interface RequestPasswordResetPayload {
  identifier: string;
  turnstileToken?: string;
}

export interface PasswordResetOtpResult {
  expiresIn: number;
  resendAfter: number;
  devCode?: string;
}

export interface ResetPasswordPayload {
  identifier: string;
  otpCode: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface ChangePasswordResult {
  revokedSessions: number;
}

export interface AuthApi {
  login(payload: LoginPayload): Promise<LoginResult>;
  requestRegistrationOtp(
    payload: RequestRegistrationOtpPayload,
  ): Promise<RegistrationOtpResult>;
  registerTenant(payload: RegisterTenantPayload): Promise<RegisteredTenant>;
  registerLandlord(payload: RegisterTenantPayload): Promise<RegisteredTenant>;
  requestPasswordReset(
    payload: RequestPasswordResetPayload,
  ): Promise<PasswordResetOtpResult>;
  resetPassword(payload: ResetPasswordPayload): Promise<null>;
  changePassword(payload: ChangePasswordPayload): Promise<ChangePasswordResult>;
  logoutAll(): Promise<{ revokedSessions: number }>;
}

export function createAuthApi(client: ApiClient): AuthApi {
  return {
    login: (payload) =>
      client.post<LoginResult>("/auth/login", {
        identifier: payload.identifier,
        password: payload.password,
        turnstileToken: payload.turnstileToken ?? "",
      }),
    requestRegistrationOtp: (payload) =>
      client.post<RegistrationOtpResult>("/auth/otp/request", {
        purpose: "register",
        channel: payload.channel,
        phone: payload.phone,
        email: payload.email,
        turnstileToken: payload.turnstileToken ?? "",
      }),
    registerTenant: (payload) =>
      client.post<RegisteredTenant>("/auth/register", payload),
    registerLandlord: (payload) =>
      client.post<RegisteredTenant>("/auth/landlord/register", payload),
    requestPasswordReset: (payload) =>
      client.post<PasswordResetOtpResult>("/auth/password/forgot", {
        identifier: payload.identifier,
        turnstileToken: payload.turnstileToken ?? "",
      }),
    resetPassword: (payload) =>
      client.post<null>("/auth/password/reset", payload),
    changePassword: (payload) =>
      client.post<ChangePasswordResult>("/auth/password/change", payload),
    logoutAll: () =>
      client.post<{ revokedSessions: number }>("/auth/logout-all"),
  };
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export function extractValidationIssues(error: unknown): ValidationIssue[] {
  if (!(error instanceof ApiError) || error.code !== "VALIDATION_ERROR") {
    return [];
  }

  if (!Array.isArray(error.details)) {
    return [];
  }

  return error.details.flatMap((item) => {
    if (typeof item !== "object" || item === null) {
      return [];
    }

    const path = (item as { path?: unknown }).path;
    const message = (item as { message?: unknown }).message;

    if (typeof path === "string" && typeof message === "string") {
      return [{ path, message }];
    }

    return [];
  });
}

export function formatRetryAfter(seconds: number): string {
  const total = Math.max(1, Math.ceil(seconds));

  if (total < 60) {
    return `${total} giây`;
  }

  const minutes = Math.ceil(total / 60);

  if (minutes < 60) {
    return `${minutes} phút`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  return remainingMinutes === 0 ? `${hours} giờ` : `${hours} giờ ${remainingMinutes} phút`;
}

export interface GetApiErrorMessageOptions {
  conflictFallback?: string;
}

export function getApiErrorMessage(
  error: unknown,
  fallback = "Đã xảy ra lỗi, vui lòng thử lại.",
  options: GetApiErrorMessageOptions = {},
): string {
  if (error instanceof ApiError) {
    const rawMessage = error.message.trim();
    const isConflict = error.status === 409;
    const message =
      rawMessage === "" || (isConflict && isGenericStateConflictMessage(rawMessage))
        ? isConflict
          ? (options.conflictFallback ?? DEFAULT_CONFLICT_MESSAGE)
          : fallback
        : rawMessage;

    return error.retryAfterSeconds === undefined
      ? message
      : `${message} Vui lòng thử lại sau ${formatRetryAfter(error.retryAfterSeconds)}.`;
  }

  if (error instanceof Error && error.message.trim() !== "") {
    return error.message;
  }

  return fallback;
}
