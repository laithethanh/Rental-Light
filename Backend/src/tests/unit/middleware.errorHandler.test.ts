import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { ForeignKeyConstraintError } from 'sequelize';
import { z } from 'zod';
import { errorHandler } from '../../middleware/errorHandler';
import { AppError, appError } from '../../utils/AppError';

interface FakeResponse {
  locals: Record<string, unknown>;
  headers: Record<string, string>;
  statusCode: number;
  body: unknown;
  setHeader: (name: string, value: string) => void;
  status: (code: number) => FakeResponse;
  json: (body: unknown) => FakeResponse;
}

const createResponse = (): FakeResponse => {
  const response: FakeResponse = {
    locals: {},
    headers: {},
    statusCode: 200,
    body: undefined,
    setHeader: (name, value) => {
      response.headers[name] = value;
    },
    status: (code) => {
      response.statusCode = code;
      return response;
    },
    json: (body) => {
      response.body = body;
      return response;
    },
  };

  return response;
};

const run = (error: unknown, response: FakeResponse): FakeResponse => {
  errorHandler(
    error,
    {} as Request,
    response as unknown as Response,
    (() => undefined) as NextFunction,
  );
  return response;
};

describe('Error handler', () => {
  it('trả 413 khi payload quá lớn', () => {
    const res = run({ type: 'entity.too.large' }, createResponse());

    expect(res.statusCode).toBe(413);
    expect(res.body).toMatchObject({ success: false, code: 'PAYLOAD_TOO_LARGE' });
  });

  it('trả 400 khi JSON sai cú pháp', () => {
    const res = run({ type: 'entity.parse.failed' }, createResponse());

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ success: false, code: 'MALFORMED_JSON' });
  });

  it('trả AppError kèm Retry-After và requestId', () => {
    const response = createResponse();
    response.locals.requestId = 'req-12345678';

    const res = run(appError('RATE_LIMITED', { retryAfterSeconds: 15 }), response);

    expect(res.statusCode).toBe(429);
    expect(res.headers['Retry-After']).toBe('15');
    expect(res.body).toEqual({
      success: false,
      code: 'RATE_LIMITED',
      message: 'Bạn thao tác quá nhanh, vui lòng thử lại sau.',
      details: undefined,
      requestId: 'req-12345678',
    });
  });

  it('không đặt Retry-After khi không có', () => {
    const res = run(appError('NOT_FOUND'), createResponse());

    expect(res.headers['Retry-After']).toBeUndefined();
    expect(res.statusCode).toBe(404);
  });

  it('chuyển ZodError thành VALIDATION_ERROR', () => {
    const parsed = z.object({ name: z.string().min(2) }).safeParse({ name: 'a' });
    const res = run(parsed.error, createResponse());

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({
      success: false,
      code: 'VALIDATION_ERROR',
      details: [{ path: 'name', message: expect.any(String) }],
    });
  });

  it('trả 409 khi vi phạm khóa ngoại', () => {
    const error = Object.create(
      ForeignKeyConstraintError.prototype,
    ) as ForeignKeyConstraintError;
    const res = run(error, createResponse());

    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ success: false, code: 'CONFLICT' });
  });

  it('trả 500 và ghi log cho lỗi không xác định', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = createResponse();
    response.locals.requestId = 'req-abcdefgh';

    const res = run(new Error('token=secret-token otp=123456'), response);

    expect(res.statusCode).toBe(500);
    expect(res.body).toMatchObject({
      success: false,
      code: 'INTERNAL',
      requestId: 'req-abcdefgh',
    });
    expect(consoleSpy).toHaveBeenCalledOnce();

    const logged = JSON.parse(String(consoleSpy.mock.calls[0][0]));
    expect(logged).toMatchObject({
      level: 'error',
      type: 'unhandled_error',
      errorType: 'Error',
      requestId: 'req-abcdefgh',
    });
    expect(logged).not.toHaveProperty('message');
    expect(logged).not.toHaveProperty('stack');
    expect(JSON.stringify(logged)).not.toContain('secret-token');
    expect(JSON.stringify(logged)).not.toContain('123456');
    consoleSpy.mockRestore();
  });

  it('ghi log an toàn khi lỗi không phải Error', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = run('unexpected', createResponse());

    expect(res.statusCode).toBe(500);
    const logged = JSON.parse(String(consoleSpy.mock.calls[0][0]));
    expect(logged.errorType).toBe('NonErrorString');
    expect(logged).not.toHaveProperty('message');
    consoleSpy.mockRestore();
  });

  it('phân biệt AppError với Error thường', () => {
    const res = run(new AppError(409, 'custom'), createResponse());

    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ message: 'custom' });
  });
});
