import rateLimit from 'express-rate-limit';
import type { RequestHandler } from 'express';
import { env } from '../config/env';
import { appError } from '../utils/AppError';

const createRateLimiter = (
  windowMinutes: number,
  maxRequestsPerIp: number,
): RequestHandler => {
  const windowMs = windowMinutes * 60 * 1000;

  return rateLimit({
    windowMs,
    limit: maxRequestsPerIp,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(
        appError('RATE_LIMITED', {
          retryAfterSeconds: windowMinutes * 60,
        }),
      );
    },
  });
};

export const otpRequestRateLimiter = createRateLimiter(
  env.auth.rateLimit.otpWindowMinutes,
  env.auth.rateLimit.otpMaxPerIp,
);

export const registerRateLimiter = createRateLimiter(
  env.auth.rateLimit.registerWindowMinutes,
  env.auth.rateLimit.registerMaxPerIp,
);

export const loginRateLimiter = createRateLimiter(
  env.auth.rateLimit.loginWindowMinutes,
  env.auth.rateLimit.loginMaxPerIp,
);

export const refreshRateLimiter = createRateLimiter(
  env.auth.rateLimit.refreshWindowMinutes,
  env.auth.rateLimit.refreshMaxPerIp,
);

export const forgotPasswordRateLimiter = createRateLimiter(
  env.auth.rateLimit.forgotPasswordWindowMinutes,
  env.auth.rateLimit.forgotPasswordMaxPerIp,
);

export const resetPasswordRateLimiter = createRateLimiter(
  env.auth.rateLimit.resetPasswordWindowMinutes,
  env.auth.rateLimit.resetPasswordMaxPerIp,
);

export const changePasswordRateLimiter = createRateLimiter(
  env.auth.rateLimit.changePasswordWindowMinutes,
  env.auth.rateLimit.changePasswordMaxPerIp,
);
