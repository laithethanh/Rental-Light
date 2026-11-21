import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { authenticate } from '../../middleware/auth.middleware';
import { signAccessToken } from '../../services/token.service';
import type { AppError } from '../../utils/AppError';

const createRequest = (headers: Record<string, string> = {}): Request =>
  ({
    get: (name: string) => headers[name.toLowerCase()],
  }) as unknown as Request;

const run = (
  req: Request,
): { error: AppError | null; req: Request; next: NextFunction } => {
  let error: AppError | null = null;
  const next = ((value?: unknown) => {
    error = (value as AppError | undefined) ?? null;
  }) as NextFunction;

  authenticate(req, {} as Response, next);

  return { error, req, next };
};

describe('Auth middleware', () => {
  it('từ chối khi thiếu header Authorization', () => {
    const { error } = run(createRequest());

    expect(error?.code).toBe('UNAUTHENTICATED');
    expect(error?.statusCode).toBe(401);
  });

  it('từ chối header sai định dạng', () => {
    expect(run(createRequest({ authorization: 'Token abc' })).error?.code).toBe(
      'UNAUTHENTICATED',
    );
    expect(run(createRequest({ authorization: 'Bearer' })).error?.code).toBe(
      'UNAUTHENTICATED',
    );
  });

  it('gắn payload vào request khi token hợp lệ', () => {
    const token = signAccessToken(5, 10);
    const { error, req } = run(
      createRequest({ authorization: `Bearer ${token}` }),
    );

    expect(error).toBeNull();
    expect(req.auth).toMatchObject({ userId: 5, sessionId: 10 });
    expect(typeof req.auth?.tokenId).toBe('string');
  });

  it('chấp nhận tiền tố bearer không phân biệt hoa thường', () => {
    const token = signAccessToken(5, 10);
    const { error } = run(createRequest({ authorization: `bearer ${token}` }));

    expect(error).toBeNull();
  });

  it('chuyển lỗi token không hợp lệ cho error handler', () => {
    const { error } = run(createRequest({ authorization: 'Bearer not-a-token' }));

    expect(error?.code).toBe('TOKEN_INVALID');
  });

  it('chuyển lỗi token hết hạn cho error handler', () => {
    const expired = jwt.sign(
      { sid: '10', type: 'access' },
      env.auth.accessToken.secret,
      {
        algorithm: 'HS256',
        subject: '5',
        jwtid: 'token-id',
        expiresIn: -1,
        issuer: env.auth.accessToken.issuer,
        audience: env.auth.accessToken.audience,
      },
    );

    const { error } = run(createRequest({ authorization: `Bearer ${expired}` }));

    expect(error?.code).toBe('TOKEN_EXPIRED');
  });

  it('không gọi next với lỗi khi xác thực thành công', () => {
    const token = signAccessToken(5, 10);
    const next = vi.fn();

    authenticate(
      createRequest({ authorization: `Bearer ${token}` }),
      {} as Response,
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });
});
