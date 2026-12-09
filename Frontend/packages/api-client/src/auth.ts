import type { ApiClient } from "./client";
import { ApiError } from "./errors";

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
}

export interface LoginResult {
  user: AuthUser;
  roles: string[];
  tokens: AuthTokens;
}

export interface RequestRegistrationOtpPayload {
  channel: AuthOtpChannel;
  target: string;
}

export interface RegistrationOtpResult {
  channel: AuthOtpChannel;
  targetMasked: string;
  expiresIn: number;
  resendAfter: number;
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
}

export interface PasswordResetOtpResult {
  expiresIn: number;
  resendAfter: number;
}

export interface ResetPasswordPayload {
  identifier: string;
  otpCode: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface AuthApi {
  login(payload: LoginPayload): Promise<LoginResult>;
  requestRegistrationOtp(
    payload: RequestRegistrationOtpPayload,
  ): Promise<RegistrationOtpResult>;
  registerTenant(payload: RegisterTenantPayload): Promise<RegisteredTenant>;
  requestPasswordReset(
    payload: RequestPasswordResetPayload,
  ): Promise<PasswordResetOtpResult>;
  resetPassword(payload: ResetPasswordPayload): Promise<null>;
}

export function createAuthApi(client: ApiClient): AuthApi {
  return {
    login: (payload) => client.post<LoginResult>("/auth/login", payload),
    requestRegistrationOtp: (payload) =>
      client.post<RegistrationOtpResult>("/auth/otp/request", {
        purpose: "register",
        channel: payload.channel,
        target: payload.target,
      }),
    registerTenant: (payload) =>
      client.post<RegisteredTenant>("/auth/register", payload),
    requestPasswordReset: (payload) =>
      client.post<PasswordResetOtpResult>("/auth/password/forgot", payload),
    resetPassword: (payload) =>
      client.post<null>("/auth/password/reset", payload),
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

export function getApiErrorMessage(
  error: unknown,
  fallback = "Đã xảy ra lỗi, vui lòng thử lại.",
): string {
  if (error instanceof ApiError && error.message.trim() !== "") {
    return error.message;
  }

  if (error instanceof Error && error.message.trim() !== "") {
    return error.message;
  }

  return fallback;
}
