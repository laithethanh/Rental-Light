import type { Request, Response } from 'express';
import { env } from '../config/env';
import {
  changePassword as changePasswordUser,
  forgotPassword as forgotPasswordUser,
  login as loginUser,
  logout as logoutUser,
  logoutAll as logoutAllUser,
  refresh as refreshSession,
  register as registerUser,
  registerLandlord as registerLandlordUser,
  requestOtp as requestOtpService,
  resetPassword as resetPasswordUser,
} from '../services/auth.service';
import type { ErrorCode } from '../constants/errorCodes';
import { normalizeClientApp } from '../constants/rbac';
import type { IssuedTokens } from '../services/session.service';
import { verifyTurnstileToken } from '../services/turnstile.service';
import { AppError, appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { clearRefreshCookie, resolveRefreshCookieName, setRefreshCookie } from '../utils/cookie';
import { getRequestContext } from '../utils/requestContext';
import { isValidAttemptKey } from '../utils/token';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  OtpRequestInput,
  RegisterInput,
  ResetPasswordInput,
} from '../validators/auth.validator';

const REFRESH_ATTEMPT_HEADER = 'x-refresh-attempt-id';
const CLIENT_APP_HEADER = 'x-client-app';

const refreshCookieNameOf = (req: Request): string =>
  resolveRefreshCookieName(req.get(CLIENT_APP_HEADER));

const FATAL_REFRESH_CODES: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  'REFRESH_TOKEN_INVALID',
  'REFRESH_TOKEN_REUSED',
  'SESSION_REVOKED',
  'SESSION_EXPIRED',
]);

const toTokenResponse = (tokens: IssuedTokens) => ({
  accessToken: tokens.accessToken,
  tokenType: 'Bearer' as const,
  expiresIn: tokens.accessTokenExpiresIn,
});

export const requestOtp = async (req: Request, res: Response): Promise<void> => {
  const payload = req.body as OtpRequestInput;

  await verifyTurnstileToken(payload.turnstileToken, req.ip);

  const result = await requestOtpService(payload);

  ApiResponse.success(res, result, 'Mã OTP đã được gửi.', 200);
};

export const register = async (req: Request, res: Response): Promise<void> => {
  const payload = req.body as RegisterInput;

  const result = await registerUser(payload);

  ApiResponse.success(res, result, 'Đăng ký thành công.', 201);
};

export const registerLandlord = async (req: Request, res: Response): Promise<void> => {
  const payload = req.body as RegisterInput;

  const result = await registerLandlordUser(payload);

  ApiResponse.success(res, result, 'Đăng ký tài khoản chủ trọ thành công.', 201);
};

export const login = async (req: Request, res: Response): Promise<void> => {
  const payload = req.body as LoginInput;
  const clientApp = normalizeClientApp(req.get(CLIENT_APP_HEADER));

  await verifyTurnstileToken(payload.turnstileToken, req.ip);

  const result = await loginUser(payload, getRequestContext(req), clientApp);

  setRefreshCookie(
    res,
    result.tokens.refreshToken,
    result.tokens.refreshTokenExpiresIn,
    refreshCookieNameOf(req),
  );

  ApiResponse.success(
    res,
    {
      user: result.user,
      roles: result.roles,
      tokens: toTokenResponse(result.tokens),
    },
    'Đăng nhập thành công.',
    200,
  );
};

export const refresh = async (req: Request, res: Response): Promise<void> => {
  const cookieName = refreshCookieNameOf(req);
  const cookieValue: unknown = req.cookies?.[cookieName];
  const rawAttemptKey = req.get(REFRESH_ATTEMPT_HEADER);
  const attemptKey = typeof rawAttemptKey === 'string' ? rawAttemptKey.trim() : null;

  if (env.auth.refreshToken.requireAttemptId && !isValidAttemptKey(attemptKey)) {
    throw appError('REFRESH_ATTEMPT_ID_REQUIRED');
  }

  try {
    const tokens = await refreshSession(
      typeof cookieValue === 'string' ? cookieValue : undefined,
      getRequestContext(req),
      isValidAttemptKey(attemptKey) ? attemptKey : null,
    );

    setRefreshCookie(res, tokens.refreshToken, tokens.refreshTokenExpiresIn, cookieName);

    ApiResponse.success(
      res,
      { tokens: toTokenResponse(tokens) },
      'Làm mới phiên đăng nhập thành công.',
      200,
    );
  } catch (error) {
    if (
      error instanceof AppError &&
      error.code !== undefined &&
      FATAL_REFRESH_CODES.has(error.code)
    ) {
      clearRefreshCookie(res, cookieName);
    }

    throw error;
  }
};

export const logout = async (req: Request, res: Response): Promise<void> => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  await logoutUser(req.auth, getRequestContext(req));

  clearRefreshCookie(res, refreshCookieNameOf(req));

  ApiResponse.success(res, null, 'Đăng xuất thành công.', 200);
};

export const logoutAll = async (req: Request, res: Response): Promise<void> => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  const revokedSessions = await logoutAllUser(req.auth.userId, getRequestContext(req));

  clearRefreshCookie(res, refreshCookieNameOf(req));

  ApiResponse.success(
    res,
    { revokedSessions },
    'Đã đăng xuất khỏi tất cả thiết bị.',
    200,
  );
};

export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
  const payload = req.body as ForgotPasswordInput;
  const clientApp = normalizeClientApp(req.get(CLIENT_APP_HEADER));

  await verifyTurnstileToken(payload.turnstileToken, req.ip);

  const result = await forgotPasswordUser(payload, clientApp);

  ApiResponse.success(
    res,
    result,
    'Nếu tài khoản tồn tại, mã OTP đã được gửi.',
    200,
  );
};

export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  const payload = req.body as ResetPasswordInput;

  await resetPasswordUser(payload, getRequestContext(req));

  clearRefreshCookie(res, refreshCookieNameOf(req));

  ApiResponse.success(
    res,
    null,
    'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.',
    200,
  );
};

export const changePassword = async (req: Request, res: Response): Promise<void> => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  const payload = req.body as ChangePasswordInput;

  const result = await changePasswordUser(
    req.auth,
    payload,
    getRequestContext(req),
  );

  ApiResponse.success(
    res,
    result,
    'Đổi mật khẩu thành công.',
    200,
  );
};
