import { Router } from 'express';
import {
  changePassword,
  forgotPassword,
  login,
  logout,
  logoutAll,
  refresh,
  register,
  registerLandlord,
  requestOtp,
  resetPassword,
} from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';
import {
  requireJsonContentType,
  requireTrustedOrigin,
} from '../middleware/originGuard.middleware';
import {
  changePasswordIpRateLimiter,
  changePasswordRateLimiter,
  forgotPasswordRateLimiter,
  loginIdentifierRateLimiter,
  loginRateLimiter,
  logoutRateLimiter,
  otpRequestRateLimiter,
  refreshRateLimiter,
  registerRateLimiter,
  resetPasswordRateLimiter,
} from '../middleware/rateLimit.middleware';
import { validateBody } from '../middleware/validate.middleware';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  otpRequestSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/auth.validator';

const router = Router();

router.post(
  '/auth/otp/request',
  otpRequestRateLimiter,
  validateBody(otpRequestSchema),
  requestOtp,
);
router.post('/auth/register', registerRateLimiter, validateBody(registerSchema), register);
router.post(
  '/auth/landlord/register',
  registerRateLimiter,
  validateBody(registerSchema),
  registerLandlord,
);
router.post(
  '/auth/login',
  loginRateLimiter,
  requireJsonContentType,
  requireTrustedOrigin,
  validateBody(loginSchema),
  loginIdentifierRateLimiter,
  login,
);
router.post('/auth/refresh', refreshRateLimiter, requireTrustedOrigin, refresh);
router.post('/auth/logout', authenticate, logoutRateLimiter, logout);
router.post('/auth/logout-all', authenticate, logoutRateLimiter, logoutAll);
router.post(
  '/auth/password/forgot',
  forgotPasswordRateLimiter,
  validateBody(forgotPasswordSchema),
  forgotPassword,
);
router.post(
  '/auth/password/reset',
  resetPasswordRateLimiter,
  validateBody(resetPasswordSchema),
  resetPassword,
);
router.post(
  '/auth/password/change',
  changePasswordIpRateLimiter,
  authenticate,
  changePasswordRateLimiter,
  validateBody(changePasswordSchema),
  changePassword,
);

export default router;
