import { Router } from 'express';
import {
  login,
  logout,
  logoutAll,
  refresh,
  register,
  requestOtp,
} from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';
import {
  otpRequestRateLimiter,
  registerRateLimiter,
} from '../middleware/rateLimit.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { otpRequestSchema, registerSchema } from '../validators/auth.validator';

const router = Router();

router.post(
  '/auth/otp/request',
  otpRequestRateLimiter,
  validateBody(otpRequestSchema),
  requestOtp,
);
router.post('/auth/register', registerRateLimiter, validateBody(registerSchema), register);
router.post('/auth/login', login);
router.post('/auth/refresh', refresh);
router.post('/auth/logout', authenticate, logout);
router.post('/auth/logout-all', authenticate, logoutAll);

export default router;
