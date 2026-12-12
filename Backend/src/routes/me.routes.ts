import { Router } from 'express';
import {
  attachMyAvatar,
  confirmContactChange,
  confirmContactVerification,
  deleteMe,
  deleteMyAvatar,
  getMe,
  getMyPermissions,
  getMySessions,
  requestContactChangeOtp,
  requestContactVerifyOtp,
  revokeMySession,
  updateMe,
} from '../controllers/me.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  avatarUploadIpRateLimiter,
  avatarUploadRateLimiter,
  contactChangeOtpConfirmRateLimiter,
  contactChangeOtpRequestRateLimiter,
  deleteAccountRateLimiter,
  sessionListRateLimiter,
  sessionRevokeRateLimiter,
} from '../middleware/rateLimit.middleware';
import { validateBody, validateParams } from '../middleware/validate.middleware';
import {
  attachAvatarSchema,
  contactChangeConfirmSchema,
  contactChangeRequestSchema,
  contactVerifyConfirmSchema,
  contactVerifyRequestSchema,
  deleteMeSchema,
  sessionIdParamSchema,
  updateMeSchema,
} from '../validators/me.validator';

const router = Router();

router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, validateBody(updateMeSchema), updateMe);
router.put(
  '/me/avatar',
  authenticate,
  avatarUploadRateLimiter,
  avatarUploadIpRateLimiter,
  requireActiveUser,
  validateBody(attachAvatarSchema),
  attachMyAvatar,
);
router.delete('/me/avatar', authenticate, avatarUploadRateLimiter, deleteMyAvatar);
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
router.post(
  '/me/contact/verify/request-otp',
  authenticate,
  contactChangeOtpRequestRateLimiter,
  validateBody(contactVerifyRequestSchema),
  requestContactVerifyOtp,
);
router.post(
  '/me/contact/verify/confirm',
  authenticate,
  contactChangeOtpConfirmRateLimiter,
  validateBody(contactVerifyConfirmSchema),
  confirmContactVerification,
);
router.delete(
  '/me',
  authenticate,
  deleteAccountRateLimiter,
  validateBody(deleteMeSchema),
  deleteMe,
);

export default router;
