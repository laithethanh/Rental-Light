import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { appError } from '../utils/AppError';

/**
 * Chặn request cross-site đến các endpoint xác thực bằng cookie (refresh).
 * - `Sec-Fetch-Site: cross-site` luôn bị chặn.
 * - Nếu có header Origin thì phải trùng CORS_ORIGIN đã cấu hình.
 * - Request không kèm Origin (API client, same-origin navigation) được cho qua.
 */
export const requireTrustedOrigin = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  if (req.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
    next(appError('FORBIDDEN'));
    return;
  }

  const origin = req.get('origin');

  if (origin === undefined || env.corsOrigin === '*') {
    next();
    return;
  }

  if (origin !== env.corsOrigin) {
    next(appError('FORBIDDEN'));
    return;
  }

  next();
};

/**
 * Endpoint đặt cookie đăng nhập phải nhận JSON: form HTML cross-site chỉ gửi được
 * content-type "simple" (urlencoded/multipart/text-plain) nên không thể gọi được.
 */
export const requireJsonContentType = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  if (!req.is('application/json')) {
    next(appError('UNSUPPORTED_MEDIA_TYPE'));
    return;
  }

  next();
};
