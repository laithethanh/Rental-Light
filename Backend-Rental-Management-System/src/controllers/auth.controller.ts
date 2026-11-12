import type { Request, Response } from 'express';
import { env } from '../config/env';
import {
  login as loginUser,
  logout as logoutUser,
  logoutAll as logoutAllUser,
  refresh as refreshSession,
  register as registerUser,
  requestOtp as requestOtpService,
} from '../services/auth.service';
import type { IssuedTokens, RequestContext } from '../services/session.service';
import { verifyTurnstileToken } from '../services/turnstile.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { clearRefreshCookie, setRefreshCookie } from '../utils/cookie';
import type { LoginInput, OtpRequestInput, RegisterInput } from '../validators/auth.validator';

const getRequestContext = (req: Request): RequestContext => ({
  userAgent: req.get('user-agent')?.slice(0, 255) ?? null,
  ipAddress: req.ip?.slice(0, 45) ?? null,
});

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

export const login = async (req: Request, res: Response): Promise<void> => {
  const payload = req.body as LoginInput;

  const result = await loginUser(payload, getRequestContext(req));

  setRefreshCookie(
    res,
    result.tokens.refreshToken,
    result.tokens.refreshTokenExpiresIn,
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
  const cookieValue: unknown = req.cookies?.[env.auth.refreshToken.cookieName];

  const tokens = await refreshSession(
    typeof cookieValue === 'string' ? cookieValue : undefined,
    getRequestContext(req),
  );

  setRefreshCookie(res, tokens.refreshToken, tokens.refreshTokenExpiresIn);

  ApiResponse.success(
    res,
    { tokens: toTokenResponse(tokens) },
    'Làm mới phiên đăng nhập thành công.',
    200,
  );
};

export const logout = async (req: Request, res: Response): Promise<void> => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  await logoutUser(req.auth, getRequestContext(req));

  clearRefreshCookie(res);

  ApiResponse.success(res, null, 'Đăng xuất thành công.', 200);
};

export const logoutAll = async (req: Request, res: Response): Promise<void> => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  const revokedSessions = await logoutAllUser(req.auth.userId, getRequestContext(req));

  clearRefreshCookie(res);

  ApiResponse.success(
    res,
    { revokedSessions },
    'Đã đăng xuất khỏi tất cả thiết bị.',
    200,
  );
};
