import type { CookieOptions, Response } from 'express';
import { env } from '../config/env';

export const REFRESH_COOKIE_PATH = '/api/auth';
export const ADMIN_REFRESH_COOKIE_SUFFIX = '_admin';

export const resolveRefreshCookieName = (clientApp?: string | null): string => {
  const normalized = typeof clientApp === 'string' ? clientApp.trim().toLowerCase() : '';

  if (normalized === 'admin') {
    return `${env.auth.refreshToken.cookieName}${ADMIN_REFRESH_COOKIE_SUFFIX}`;
  }

  return env.auth.refreshToken.cookieName;
};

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
  cookieName: string = env.auth.refreshToken.cookieName,
): void => {
  res.cookie(cookieName, refreshToken, {
    ...buildCookieOptions(),
    maxAge: maxAgeSeconds * 1000,
  });
};

export const clearRefreshCookie = (
  res: Response,
  cookieName: string = env.auth.refreshToken.cookieName,
): void => {
  res.clearCookie(cookieName, buildCookieOptions());
};
