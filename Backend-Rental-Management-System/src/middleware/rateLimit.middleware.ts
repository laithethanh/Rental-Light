import { createHmac } from 'node:crypto';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import type { Request, RequestHandler } from 'express';
import { env } from '../config/env';
import { SequelizeRateLimitStore } from '../services/rateLimit.store';
import { appError } from '../utils/AppError';

type KeyScope = 'ip' | 'user' | 'login-identifier';

const hashLoginIdentifier = (req: Request): string | null => {
  const body: unknown = req.body;
  const identifier =
    typeof body === 'object' && body !== null && 'identifier' in body
      ? (body as { identifier?: unknown }).identifier
      : undefined;

  if (typeof identifier !== 'string' || identifier.trim() === '') {
    return null;
  }

  return createHmac('sha256', env.auth.otp.hashPepper)
    .update(identifier.trim().toLowerCase())
    .digest('hex');
};

interface RateLimiterOptions {
  prefix: string;
  windowMinutes: number;
  maxRequests: number;
  keyScope?: KeyScope;
}

const createRateLimiter = ({
  prefix,
  windowMinutes,
  maxRequests,
  keyScope = 'ip',
}: RateLimiterOptions): RequestHandler => {
  const windowMs = windowMinutes * 60 * 1000;

  return rateLimit({
    windowMs,
    limit: maxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: new SequelizeRateLimitStore(),
    keyGenerator: (req) => {
      if (keyScope === 'user' && req.auth !== undefined) {
        return `${prefix}:user:${req.auth.userId}`;
      }

      if (keyScope === 'login-identifier') {
        const identifierHash = hashLoginIdentifier(req);

        if (identifierHash !== null) {
          // Ghép thêm IP để kẻ tấn công từ IP khác không đốt hạn mức của nạn nhân;
          // chống dò diện rộng do khoá tạm theo tài khoản đảm nhiệm.
          return `${prefix}:identifier:${identifierHash}:ip:${ipKeyGenerator(
            req.ip ?? 'unknown',
          )}`;
        }
      }

      return `${prefix}:ip:${ipKeyGenerator(req.ip ?? 'unknown')}`;
    },
    handler: (_req, _res, next) => {
      next(
        appError('RATE_LIMITED', {
          retryAfterSeconds: windowMinutes * 60,
        }),
      );
    },
  });
};

export const otpRequestRateLimiter = createRateLimiter({
  prefix: 'auth:otp-request',
  windowMinutes: env.auth.rateLimit.otpWindowMinutes,
  maxRequests: env.auth.rateLimit.otpMaxPerIp,
});

export const registerRateLimiter = createRateLimiter({
  prefix: 'auth:register',
  windowMinutes: env.auth.rateLimit.registerWindowMinutes,
  maxRequests: env.auth.rateLimit.registerMaxPerIp,
});

export const loginRateLimiter = createRateLimiter({
  prefix: 'auth:login',
  windowMinutes: env.auth.rateLimit.loginWindowMinutes,
  maxRequests: env.auth.rateLimit.loginMaxPerIp,
});

export const loginIdentifierRateLimiter = createRateLimiter({
  prefix: 'auth:login',
  windowMinutes: env.auth.rateLimit.loginIdentifierWindowMinutes,
  maxRequests: env.auth.rateLimit.loginIdentifierMax,
  keyScope: 'login-identifier',
});

export const refreshRateLimiter = createRateLimiter({
  prefix: 'auth:refresh',
  windowMinutes: env.auth.rateLimit.refreshWindowMinutes,
  maxRequests: env.auth.rateLimit.refreshMaxPerIp,
});

export const forgotPasswordRateLimiter = createRateLimiter({
  prefix: 'auth:password-forgot',
  windowMinutes: env.auth.rateLimit.forgotPasswordWindowMinutes,
  maxRequests: env.auth.rateLimit.forgotPasswordMaxPerIp,
});

export const resetPasswordRateLimiter = createRateLimiter({
  prefix: 'auth:password-reset',
  windowMinutes: env.auth.rateLimit.resetPasswordWindowMinutes,
  maxRequests: env.auth.rateLimit.resetPasswordMaxPerIp,
});

export const changePasswordIpRateLimiter = createRateLimiter({
  prefix: 'auth:password-change:ip',
  windowMinutes: env.auth.rateLimit.changePasswordIpWindowMinutes,
  maxRequests: env.auth.rateLimit.changePasswordIpMaxPerIp,
});

export const changePasswordRateLimiter = createRateLimiter({
  prefix: 'auth:password-change',
  windowMinutes: env.auth.rateLimit.changePasswordWindowMinutes,
  maxRequests: env.auth.rateLimit.changePasswordMaxPerIp,
  keyScope: 'user',
});

export const logoutRateLimiter = createRateLimiter({
  prefix: 'auth:logout',
  windowMinutes: env.auth.rateLimit.logoutWindowMinutes,
  maxRequests: env.auth.rateLimit.logoutMaxPerUser,
  keyScope: 'user',
});
