import { createHmac } from 'node:crypto';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import type { Request, RequestHandler } from 'express';
import { env } from '../config/env';
import { RedisRateLimitStore } from '../services/rateLimit.store';
import { appError } from '../utils/AppError';

type KeyScope = 'ip' | 'user' | 'user-ip' | 'login-identifier';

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
    store: new RedisRateLimitStore(),
    keyGenerator: (req) => {
      const ipKey = ipKeyGenerator(req.ip ?? 'unknown');

      if (keyScope === 'user' && req.auth !== undefined) {
        return `${prefix}:user:${req.auth.userId}`;
      }

      if (keyScope === 'user-ip' && req.auth !== undefined) {
        // Khoá theo cả tài khoản và IP: một tài khoản không đốt hạn mức của
        // tài khoản khác, đồng thời nhiều tài khoản trên cùng IP vẫn bị giới hạn.
        return `${prefix}:user:${req.auth.userId}:ip:${ipKey}`;
      }

      if (keyScope === 'login-identifier') {
        const identifierHash = hashLoginIdentifier(req);

        if (identifierHash !== null) {
          // Ghép thêm IP để kẻ tấn công từ IP khác không đốt hạn mức của nạn nhân;
          // chống dò diện rộng do khoá tạm theo tài khoản đảm nhiệm.
          return `${prefix}:identifier:${identifierHash}:ip:${ipKey}`;
        }
      }

      return `${prefix}:ip:${ipKey}`;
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

export const contactChangeOtpRequestRateLimiter = createRateLimiter({
  prefix: 'me:contact-otp-request',
  windowMinutes: env.auth.rateLimit.contactChangeOtpRequestWindowMinutes,
  maxRequests: env.auth.rateLimit.contactChangeOtpRequestMax,
  keyScope: 'user-ip',
});

export const contactChangeOtpConfirmRateLimiter = createRateLimiter({
  prefix: 'me:contact-otp-confirm',
  windowMinutes: env.auth.rateLimit.contactChangeOtpConfirmWindowMinutes,
  maxRequests: env.auth.rateLimit.contactChangeOtpConfirmMax,
  keyScope: 'user-ip',
});

export const deleteAccountRateLimiter = createRateLimiter({
  prefix: 'me:delete-account',
  windowMinutes: env.auth.rateLimit.deleteAccountWindowMinutes,
  maxRequests: env.auth.rateLimit.deleteAccountMax,
  keyScope: 'user-ip',
});

export const avatarUploadRateLimiter = createRateLimiter({
  prefix: 'me:avatar-upload:user',
  windowMinutes: env.auth.rateLimit.avatarUploadWindowMinutes,
  maxRequests: env.auth.rateLimit.avatarUploadMax,
  keyScope: 'user',
});

export const avatarUploadIpRateLimiter = createRateLimiter({
  prefix: 'me:avatar-upload:ip',
  windowMinutes: env.auth.rateLimit.avatarUploadIpWindowMinutes,
  maxRequests: env.auth.rateLimit.avatarUploadIpMax,
  keyScope: 'ip',
});

export const uploadPresignRateLimiter = createRateLimiter({
  prefix: 'uploads:presign',
  windowMinutes: env.auth.rateLimit.uploadPresignWindowMinutes,
  maxRequests: env.auth.rateLimit.uploadPresignMax,
  keyScope: 'user-ip',
});

export const uploadCompleteRateLimiter = createRateLimiter({
  prefix: 'uploads:complete',
  windowMinutes: env.auth.rateLimit.uploadCompleteWindowMinutes,
  maxRequests: env.auth.rateLimit.uploadCompleteMax,
  keyScope: 'user-ip',
});

export const uploadProxyRateLimiter = createRateLimiter({
  prefix: 'uploads:proxy',
  windowMinutes: env.auth.rateLimit.uploadProxyWindowMinutes,
  maxRequests: env.auth.rateLimit.uploadProxyMax,
  keyScope: 'user-ip',
});

export const fileSignedUrlRateLimiter = createRateLimiter({
  prefix: 'files:signed-url',
  windowMinutes: env.auth.rateLimit.fileSignedUrlWindowMinutes,
  maxRequests: env.auth.rateLimit.fileSignedUrlMax,
  keyScope: 'user-ip',
});

export const sessionListRateLimiter = createRateLimiter({
  prefix: 'me:session-list',
  windowMinutes: env.auth.rateLimit.sessionListWindowMinutes,
  maxRequests: env.auth.rateLimit.sessionListMax,
  keyScope: 'user-ip',
});

export const sessionRevokeRateLimiter = createRateLimiter({
  prefix: 'me:session-revoke',
  windowMinutes: env.auth.rateLimit.sessionRevokeWindowMinutes,
  maxRequests: env.auth.rateLimit.sessionRevokeMax,
  keyScope: 'user-ip',
});

export const adminReadRateLimiter = createRateLimiter({
  prefix: 'admin:read',
  windowMinutes: env.auth.rateLimit.adminReadWindowMinutes,
  maxRequests: env.auth.rateLimit.adminReadMax,
  keyScope: 'user-ip',
});

export const adminWriteRateLimiter = createRateLimiter({
  prefix: 'admin:write',
  windowMinutes: env.auth.rateLimit.adminWriteWindowMinutes,
  maxRequests: env.auth.rateLimit.adminWriteMax,
  keyScope: 'user-ip',
});

export const paymentCallbackRateLimiter = createRateLimiter({
  prefix: 'public:payment-callback',
  windowMinutes: 1,
  maxRequests: 300,
  keyScope: 'ip',
});

export const publicReadRateLimiter = createRateLimiter({
  prefix: 'public:read',
  windowMinutes: env.auth.rateLimit.publicReadWindowMinutes,
  maxRequests: env.auth.rateLimit.publicReadMax,
  keyScope: 'ip',
});

export const favoriteWriteRateLimiter = createRateLimiter({
  prefix: 'me:favorites:write',
  windowMinutes: env.auth.rateLimit.favoriteWriteWindowMinutes,
  maxRequests: env.auth.rateLimit.favoriteWriteMax,
  keyScope: 'user-ip',
});

export const notificationReadRateLimiter = createRateLimiter({
  prefix: 'me:notifications:read',
  windowMinutes: 1,
  maxRequests: 120,
  keyScope: 'user-ip',
});

export const notificationWriteRateLimiter = createRateLimiter({
  prefix: 'me:notifications:write',
  windowMinutes: 1,
  maxRequests: 60,
  keyScope: 'user-ip',
});

export const rentalRequestReadRateLimiter = createRateLimiter({
  prefix: 'rental-requests:read',
  windowMinutes: 1,
  maxRequests: 120,
  keyScope: 'user-ip',
});

export const rentalRequestWriteRateLimiter = createRateLimiter({
  prefix: 'rental-requests:write',
  windowMinutes: 1,
  maxRequests: 30,
  keyScope: 'user-ip',
});

export const depositReadRateLimiter = createRateLimiter({
  prefix: 'deposits:read',
  windowMinutes: 1,
  maxRequests: 120,
  keyScope: 'user-ip',
});

export const depositWriteRateLimiter = createRateLimiter({
  prefix: 'deposits:write',
  windowMinutes: 1,
  maxRequests: 30,
  keyScope: 'user-ip',
});

export const contractReadRateLimiter = createRateLimiter({
  prefix: 'contracts:read',
  windowMinutes: 1,
  maxRequests: 120,
  keyScope: 'user-ip',
});

export const contractWriteRateLimiter = createRateLimiter({
  prefix: 'contracts:write',
  windowMinutes: 1,
  maxRequests: 30,
  keyScope: 'user-ip',
});

export const paymentReadRateLimiter = createRateLimiter({
  prefix: 'payments:read',
  windowMinutes: 1,
  maxRequests: 120,
  keyScope: 'user-ip',
});

export const paymentWriteRateLimiter = createRateLimiter({
  prefix: 'payments:write',
  windowMinutes: 1,
  maxRequests: 30,
  keyScope: 'user-ip',
});

export const meterReadRateLimiter = createRateLimiter({
  prefix: 'meter-readings:read',
  windowMinutes: 1,
  maxRequests: 120,
  keyScope: 'user-ip',
});

export const meterWriteRateLimiter = createRateLimiter({
  prefix: 'meter-readings:write',
  windowMinutes: 1,
  maxRequests: 30,
  keyScope: 'user-ip',
});

export const billReadRateLimiter = createRateLimiter({
  prefix: 'bills:read',
  windowMinutes: 1,
  maxRequests: 120,
  keyScope: 'user-ip',
});

export const billWriteRateLimiter = createRateLimiter({
  prefix: 'bills:write',
  windowMinutes: 1,
  maxRequests: 30,
  keyScope: 'user-ip',
});

export const maintenanceReadRateLimiter = createRateLimiter({
  prefix: 'maintenance-requests:read',
  windowMinutes: 1,
  maxRequests: 120,
  keyScope: 'user-ip',
});

export const maintenanceWriteRateLimiter = createRateLimiter({
  prefix: 'maintenance-requests:write',
  windowMinutes: 1,
  maxRequests: 30,
  keyScope: 'user-ip',
});

// Bảo vệ các thao tác thay đổi dữ liệu định danh / tài khoản nhận tiền:
// chống dò mật khẩu hiện tại và spam thay đổi tài khoản nhận tiền.
export const accountChangeRateLimiter = createRateLimiter({
  prefix: 'accounts:change',
  windowMinutes: env.auth.rateLimit.accountChangeWindowMinutes,
  maxRequests: env.auth.rateLimit.accountChangeMax,
  keyScope: 'user-ip',
});
