import type { CookieOptions, Response } from 'express';
import { env } from '../config/env';

export const REFRESH_COOKIE_PATH = '/api/auth';

const buildCookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: env.auth.refreshToken.cookieSecure,
  sameSite: env.auth.refreshToken.cookieSameSite,
  path: REFRESH_COOKIE_PATH,
  ...(env.auth.refreshToken.cookieDomain !== ''
    ? { domain: env.auth.refreshToken.cookieDomain }
    : {}),
});

export const setRefreshCookie = (
  res: Response,
  refreshToken: string,
  maxAgeSeconds: number,
): void => {
  res.cookie(env.auth.refreshToken.cookieName, refreshToken, {
    ...buildCookieOptions(),
    maxAge: maxAgeSeconds * 1000,
  });
};

export const clearRefreshCookie = (res: Response): void => {
  res.clearCookie(env.auth.refreshToken.cookieName, buildCookieOptions());
};
