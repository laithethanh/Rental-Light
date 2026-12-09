import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import type { AppError } from '../../utils/AppError';

const loadGuard = async (corsOrigin?: string) => {
  vi.resetModules();
  vi.unstubAllEnvs();

  if (corsOrigin !== undefined) {
    vi.stubEnv('CORS_ORIGIN', corsOrigin);
  }

  return import('../../middleware/originGuard.middleware.js');
};

const createRequest = (headers: Record<string, string> = {}): Request =>
  ({
    get: (name: string) => headers[name.toLowerCase()],
  }) as unknown as Request;

const invoke = (
  handler: (req: Request, res: Response, next: NextFunction) => void,
  req: Request,
): AppError | null => {
  let error: AppError | null = null;
  handler(req, {} as Response, ((value?: unknown) => {
    error = (value as AppError | undefined) ?? null;
  }) as NextFunction);
  return error;
};

describe('Origin guard', () => {
  it('cho phép request không có Origin', async () => {
    const { requireTrustedOrigin } = await loadGuard('https://app.example.com');

    expect(invoke(requireTrustedOrigin, createRequest())).toBeNull();
  });

  it('chặn request cross-site', async () => {
    const { requireTrustedOrigin } = await loadGuard('https://app.example.com');
    const error = invoke(
      requireTrustedOrigin,
      createRequest({ 'sec-fetch-site': 'cross-site' }),
    );

    expect(error?.code).toBe('FORBIDDEN');
  });

  it('cho phép Origin trùng cấu hình', async () => {
    const { requireTrustedOrigin } = await loadGuard('https://app.example.com');

    expect(
      invoke(
        requireTrustedOrigin,
        createRequest({ origin: 'https://app.example.com' }),
      ),
    ).toBeNull();
  });

  it('chặn Origin khác cấu hình', async () => {
    const { requireTrustedOrigin } = await loadGuard('https://app.example.com');
    const error = invoke(
      requireTrustedOrigin,
      createRequest({ origin: 'https://evil.example.com' }),
    );

    expect(error?.code).toBe('FORBIDDEN');
  });

  it('cho phép mọi Origin khi cấu hình wildcard', async () => {
    const { requireTrustedOrigin } = await loadGuard('*');

    expect(
      invoke(requireTrustedOrigin, createRequest({ origin: 'https://any.example.com' })),
    ).toBeNull();
  });

  it('cho phép Origin thuộc danh sách nhiều origin', async () => {
    const { requireTrustedOrigin } = await loadGuard(
      'https://app.example.com,https://admin.example.com',
    );

    expect(
      invoke(
        requireTrustedOrigin,
        createRequest({ origin: 'https://admin.example.com' }),
      ),
    ).toBeNull();
  });

  it('chặn Origin không thuộc danh sách nhiều origin', async () => {
    const { requireTrustedOrigin } = await loadGuard(
      'https://app.example.com,https://admin.example.com',
    );

    expect(
      invoke(
        requireTrustedOrigin,
        createRequest({ origin: 'https://evil.example.com' }),
      )?.code,
    ).toBe('FORBIDDEN');
  });

  it('chỉ chấp nhận content-type JSON', async () => {
    const { requireJsonContentType } = await loadGuard();

    const jsonRequest = {
      is: (type: string) => (type === 'application/json' ? 'application/json' : false),
    } as unknown as Request;
    expect(invoke(requireJsonContentType, jsonRequest)).toBeNull();

    const formRequest = {
      is: () => false,
    } as unknown as Request;
    expect(invoke(requireJsonContentType, formRequest)?.code).toBe(
      'UNSUPPORTED_MEDIA_TYPE',
    );
  });
});
