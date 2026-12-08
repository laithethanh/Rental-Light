import { describe, expect, it } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { notFoundHandler } from '../../middleware/notFoundHandler';
import type { AppError } from '../../utils/AppError';

describe('Not found handler', () => {
  it('chuyển lỗi 404 kèm phương thức và đường dẫn', () => {
    let captured: AppError | undefined;
    const req = { method: 'GET', originalUrl: '/api/unknown?x=1' } as Request;
    const next = ((error?: unknown) => {
      captured = error as AppError;
    }) as NextFunction;

    notFoundHandler(req, {} as Response, next);

    expect(captured).toBeInstanceOf(Error);
    expect(captured?.statusCode).toBe(404);
    expect(captured?.code).toBe('ROUTE_NOT_FOUND');
    expect(captured?.message).not.toContain('/api/unknown');
    expect(captured?.message).not.toContain('x=1');
  });
});
