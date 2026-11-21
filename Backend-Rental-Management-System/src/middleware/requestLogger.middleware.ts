import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '../utils/logger';
import { runWithRequestLogContext } from '../utils/logContext';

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

    const routePath = typeof req.route?.path === 'string' ? req.route.path : undefined;
    const route = routePath === undefined ? 'unmatched' : `${req.baseUrl}${routePath}`;
    const method = /^(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)$/.test(req.method)
      ? req.method
      : 'OTHER';

    logger.info('http_request', {
      requestId,
      method,
      route,
      status: res.statusCode,
      durationMs: Math.round(durationMs),
    });
  });

  runWithRequestLogContext(requestId, next);
};
