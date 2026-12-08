import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { requestLogger } from '../../middleware/requestLogger.middleware';
import { logger } from '../../utils/logger';

interface FakeResponse extends EventEmitter {
  locals: Record<string, unknown>;
  headers: Record<string, string>;
  statusCode: number;
  path: string;
  setHeader: (name: string, value: string) => void;
}

const createResponse = (): FakeResponse => {
  const response = new EventEmitter() as FakeResponse;
  response.locals = {};
  response.headers = {};
  response.statusCode = 200;
  response.path = '/api/test';
  response.setHeader = (name, value) => {
    response.headers[name] = value;
  };
  return response;
};

const createRequest = (
  headers: Record<string, string> = {},
  method = 'GET',
  path = '/api/test',
): Request =>
  ({
    method,
    path,
    get: (name: string) => headers[name.toLowerCase()],
  }) as unknown as Request;

describe('Request logger', () => {
  it('giữ request id hợp lệ và đặt header', () => {
    const res = createResponse();
    const next = vi.fn() as NextFunction;

    requestLogger(
      createRequest({ 'x-request-id': 'request-12345' }),
      res as unknown as Response,
      next,
    );

    expect(next).toHaveBeenCalledOnce();
    expect(res.locals.requestId).toBe('request-12345');
    expect(res.headers['X-Request-Id']).toBe('request-12345');
  });

  it('thay request id không hợp lệ bằng UUID', () => {
    const res = createResponse();

    requestLogger(
      createRequest({ 'x-request-id': 'short' }),
      res as unknown as Response,
      vi.fn() as NextFunction,
    );

    expect(res.locals.requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(res.headers['X-Request-Id']).toBe(res.locals.requestId);
  });

  it('ghi log JSON khi request kết thúc, không lộ dữ liệu nhạy cảm', () => {
    const logSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const res = createResponse();
    res.statusCode = 201;

    requestLogger(
      createRequest(
        {
          'x-request-id': 'request-abcdefgh',
          authorization: 'Bearer secret-token',
          cookie: 'rms_refresh_token=secret',
        },
        'POST',
        '/api/auth/login',
      ),
      res as unknown as Response,
      vi.fn() as NextFunction,
    );

    res.emit('finish');

    expect(logSpy).toHaveBeenCalledOnce();
    const payload = JSON.parse(String(logSpy.mock.calls[0][0]));

    expect(payload).toMatchObject({
      level: 'info',
      type: 'http_request',
      requestId: 'request-abcdefgh',
      method: 'POST',
      route: 'unmatched',
      status: 201,
      durationMs: expect.any(Number),
      timestamp: expect.any(String),
    });
    expect(payload).not.toHaveProperty('path');
    expect(JSON.stringify(payload)).not.toContain('secret');
    logSpy.mockRestore();
  });

  it('propagates the request ID to logs emitted inside the request', () => {
    const logSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const res = createResponse();

    requestLogger(
      createRequest({ 'x-request-id': 'request-context-1' }),
      res as unknown as Response,
      (() => logger.info('downstream_event')) as NextFunction,
    );

    expect(logSpy).toHaveBeenCalledOnce();
    const payload = JSON.parse(String(logSpy.mock.calls[0][0]));
    expect(payload).toMatchObject({
      type: 'downstream_event',
      requestId: 'request-context-1',
    });
    logSpy.mockRestore();
  });
});
