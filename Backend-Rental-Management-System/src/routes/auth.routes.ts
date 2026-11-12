import { Router } from 'express';
import {
  changePassword,
  forgotPassword,
  login,
  logout,
  logoutAll,
  refresh,
  register,
  requestOtp,
  resetPassword,
} from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';
import {
  changePasswordRateLimiter,
  forgotPasswordRateLimiter,
  loginRateLimiter,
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
router.post('/auth/login', loginRateLimiter, validateBody(loginSchema), login);
router.post('/auth/refresh', refreshRateLimiter, refresh);
router.post('/auth/logout', authenticate, logout);
router.post('/auth/logout-all', authenticate, logoutAll);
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
  authenticate,
  changePasswordRateLimiter,
  validateBody(changePasswordSchema),
  changePassword,
);

export default router;
