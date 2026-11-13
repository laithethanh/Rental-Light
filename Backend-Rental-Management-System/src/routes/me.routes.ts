import { Router } from 'express';
import {
  confirmContactChange,
  deleteMe,
  getMe,
  getMyPermissions,
  getMySessions,
  requestContactChangeOtp,
  revokeMySession,
  updateMe,
} from '../controllers/me.controller';
import { authenticate } from '../middleware/auth.middleware';
import {
  changePasswordRateLimiter,
  otpRequestRateLimiter,
  resetPasswordRateLimiter,
} from '../middleware/rateLimit.middleware';
import { validateBody, validateParams } from '../middleware/validate.middleware';
import {
  contactChangeConfirmSchema,
  contactChangeRequestSchema,
  deleteMeSchema,
  sessionIdParamSchema,
  updateMeSchema,
} from '../validators/me.validator';

const router = Router();

router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, validateBody(updateMeSchema), updateMe);
router.get('/me/permissions', authenticate, getMyPermissions);
router.get('/me/sessions', authenticate, getMySessions);
router.delete(
  '/me/sessions/:sessionId',
  authenticate,
  validateParams(sessionIdParamSchema),
  revokeMySession,
);
router.post(
  '/me/contact/change/request-otp',
  authenticate,
  otpRequestRateLimiter,
  validateBody(contactChangeRequestSchema),
  requestContactChangeOtp,
);
router.post(
  '/me/contact/change/confirm',
  authenticate,
  resetPasswordRateLimiter,
  validateBody(contactChangeConfirmSchema),
  confirmContactChange,
);
router.delete(
  '/me',
  authenticate,
  changePasswordRateLimiter,
  validateBody(deleteMeSchema),
  deleteMe,
);

export default router;
