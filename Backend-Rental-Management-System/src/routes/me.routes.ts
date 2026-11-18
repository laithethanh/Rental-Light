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
  contactChangeOtpConfirmRateLimiter,
  contactChangeOtpRequestRateLimiter,
  deleteAccountRateLimiter,
  sessionListRateLimiter,
  sessionRevokeRateLimiter,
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
router.get('/me/sessions', authenticate, sessionListRateLimiter, getMySessions);
router.delete(
  '/me/sessions/:sessionId',
  authenticate,
  sessionRevokeRateLimiter,
  validateParams(sessionIdParamSchema),
  revokeMySession,
);
router.post(
  '/me/contact/change/request-otp',
  authenticate,
  contactChangeOtpRequestRateLimiter,
  validateBody(contactChangeRequestSchema),
  requestContactChangeOtp,
);
router.post(
  '/me/contact/change/confirm',
  authenticate,
  contactChangeOtpConfirmRateLimiter,
  validateBody(contactChangeConfirmSchema),
  confirmContactChange,
);
router.delete(
  '/me',
  authenticate,
  deleteAccountRateLimiter,
  validateBody(deleteMeSchema),
  deleteMe,
);

export default router;
