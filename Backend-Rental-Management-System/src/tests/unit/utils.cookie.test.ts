import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import {
  clearRefreshCookie,
  REFRESH_COOKIE_PATH,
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
});
