import type { CookieOptions, Response } from 'express';
import { env } from '../config/env';
import { normalizeClientApp, type ClientApp } from '../constants/rbac';

export const REFRESH_COOKIE_PATH = '/api/auth';
export const ADMIN_REFRESH_COOKIE_SUFFIX = '_admin';

export const CLIENT_APP_REFRESH_COOKIE_SUFFIX: Readonly<Record<ClientApp, string>> = {
  tenant: '_tenant',
  landlord: '_landlord',
  admin: ADMIN_REFRESH_COOKIE_SUFFIX,
};

/**
 * Tên cookie refresh theo cổng. Mỗi cổng có phiên riêng để đăng nhập tenant
 * không mở phiên cho landlord và ngược lại. Khi client không khai báo cổng
 * (client cũ/tích hợp ngoài), giữ tên gốc để tương thích ngược.
 */
export const resolveRefreshCookieName = (clientApp?: string | null): string => {
  const app = normalizeClientApp(clientApp);

  if (app === null) {
    return env.auth.refreshToken.cookieName;
  }

  return `${env.auth.refreshToken.cookieName}${CLIENT_APP_REFRESH_COOKIE_SUFFIX[app]}`;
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
