import { describe, expect, it } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../middleware/validate.middleware';
import type { AppError } from '../../utils/AppError';

const invoke = (
  handler: ReturnType<typeof validateBody>,
  req: Partial<Request>,
): { error: AppError | null; req: Partial<Request> } => {
  let error: AppError | null = null;
  const next = ((value?: unknown) => {
    error = (value as AppError | undefined) ?? null;
  }) as NextFunction;

  handler(req as Request, {} as Response, next);

  return { error, req };
};

describe('Validate middleware', () => {
  it('thay thế body bằng dữ liệu đã biến đổi', () => {
    const schema = z.object({ name: z.string().trim().transform((v) => v.toUpperCase()) });
    const req: Partial<Request> = { body: { name: ' alice ' } };

    const result = invoke(validateBody(schema), req);

    expect(result.error).toBeNull();
    expect(result.req.body).toEqual({ name: 'ALICE' });
  });

  it('trả VALIDATION_ERROR kèm đường dẫn lỗi', () => {
    const schema = z.object({ user: z.object({ age: z.number().min(18) }) });
    const req: Partial<Request> = { body: { user: { age: 10 } } };

    const result = invoke(validateBody(schema), req);

    expect(result.error?.code).toBe('VALIDATION_ERROR');
    expect(result.error?.details).toEqual([
      { path: 'user.age', message: expect.any(String) },
    ]);
  });

  it('ép kiểu và thay thế params', () => {
    const schema = z.object({ id: z.coerce.number().int().positive() });
    const req: Partial<Request> = { params: { id: '12' } };

    const result = invoke(validateParams(schema), req);

    expect(result.error).toBeNull();
    expect(result.req.params).toEqual({ id: 12 });
  });

  it('báo lỗi params không hợp lệ', () => {
    const schema = z.object({ id: z.coerce.number().int().positive() });
    const req: Partial<Request> = { params: { id: '0' } };

    const result = invoke(validateParams(schema), req);

    expect(result.error?.code).toBe('VALIDATION_ERROR');
    expect(result.error?.details).toEqual([
      { path: 'id', message: expect.any(String) },
    ]);
  });

  it('lưu query đã kiểm tra vào validatedQuery', () => {
    const schema = z.object({
      page: z.coerce.number().int().min(1).default(1),
      search: z.string().trim().optional(),
    });
    const req: Partial<Request> = { query: { page: '3', search: ' abc ' } };

    const result = invoke(validateQuery(schema), req);

    expect(result.error).toBeNull();
    expect(result.req.validatedQuery).toEqual({ page: 3, search: 'abc' });
    expect(result.req.query).toEqual({ page: '3', search: ' abc ' });
  });

  it('báo lỗi query không hợp lệ', () => {
    const schema = z.object({ page: z.coerce.number().int().min(1) });
    const req: Partial<Request> = { query: { page: '0' } };

    const result = invoke(validateQuery(schema), req);

    expect(result.error?.code).toBe('VALIDATION_ERROR');
  });
});
