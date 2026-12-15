import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import {
  clearRefreshCookie,
  REFRESH_COOKIE_PATH,
  resolveRefreshCookieName,
  setRefreshCookie,
} from '../../utils/cookie';

const createResponse = () =>
  ({
    cookie: vi.fn(),
    clearCookie: vi.fn(),
  }) as unknown as Response & {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
  };

describe('Cookie utils', () => {
  it('đặt refresh cookie với thuộc tính an toàn', () => {
    const res = createResponse();

    setRefreshCookie(res, 'refresh-token-value', 60);

    expect(REFRESH_COOKIE_PATH).toBe('/api/auth');
    expect(res.cookie).toHaveBeenCalledWith('rms_refresh_token', 'refresh-token-value', {
      httpOnly: true,
      secure: false,
      sameSite: 'strict',
      path: '/api/auth',
      maxAge: 60_000,
    });
  });

  it('xóa refresh cookie với cùng thuộc tính', () => {
    const res = createResponse();

    clearRefreshCookie(res);

    expect(res.clearCookie).toHaveBeenCalledWith('rms_refresh_token', {
      httpOnly: true,
      secure: false,
      sameSite: 'strict',
      path: '/api/auth',
    });
  });

  it('thêm domain khi được cấu hình', async () => {
    vi.resetModules();
    vi.stubEnv('REFRESH_COOKIE_DOMAIN', '.example.com');

    const cookieModule = await import('../../utils/cookie.js');
    const res = createResponse();

    cookieModule.setRefreshCookie(res, 'token', 1);

    expect(res.cookie).toHaveBeenCalledWith(
      'rms_refresh_token',
      'token',
      expect.objectContaining({ domain: '.example.com' }),
    );
  });

  it('dùng tên cookie tùy chỉnh', async () => {
    vi.resetModules();
    vi.stubEnv('REFRESH_COOKIE_NAME', 'custom_cookie');

    const cookieModule = await import('../../utils/cookie.js');
    const res = createResponse();

    cookieModule.clearRefreshCookie(res);

    expect(res.clearCookie).toHaveBeenCalledWith('custom_cookie', expect.any(Object));
  });

  it('keeps each portal refresh cookie separate', () => {
    expect(resolveRefreshCookieName('admin')).toBe('rms_refresh_token_admin');
    expect(resolveRefreshCookieName('ADMIN')).toBe('rms_refresh_token_admin');
    expect(resolveRefreshCookieName('tenant')).toBe('rms_refresh_token_tenant');
    expect(resolveRefreshCookieName('TENANT')).toBe('rms_refresh_token_tenant');
    expect(resolveRefreshCookieName('landlord')).toBe('rms_refresh_token_landlord');
    expect(resolveRefreshCookieName()).toBe('rms_refresh_token');
    expect(resolveRefreshCookieName('unknown-app')).toBe('rms_refresh_token');
  });

  it('writes and clears the refresh cookie by explicit name', () => {
    const res = createResponse();

    setRefreshCookie(res, 'token', 60, 'rms_refresh_token_admin');
    clearRefreshCookie(res, 'rms_refresh_token_admin');

    expect(res.cookie).toHaveBeenCalledWith(
      'rms_refresh_token_admin',
      'token',
      expect.any(Object),
    );
    expect(res.clearCookie).toHaveBeenCalledWith(
      'rms_refresh_token_admin',
      expect.any(Object),
    );
  });
});
