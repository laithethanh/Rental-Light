import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,128}$/;

const resolveRequestId = (incoming: string | undefined): string =>
  incoming !== undefined && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();

/**
 * Gán requestId cho mỗi request và ghi log kết thúc request.
 * Không log body, query string, header Authorization hay cookie để tránh lộ dữ liệu nhạy cảm.
 */
export const requestLogger = (req: Request, res: Response, next: NextFunction): void => {
  const requestId = resolveRequestId(req.get('x-request-id'));

  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;

    console.log(
      JSON.stringify({
        level: 'info',
        type: 'http_request',
        requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Math.round(durationMs),
      }),
    );
  });

  next();
};
