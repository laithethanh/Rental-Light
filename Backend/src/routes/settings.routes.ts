import { Router } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/settings.controller';
import { authenticate } from '../middleware/auth.middleware';
import {
  adminReadRateLimiter,
  adminWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { validateBody } from '../middleware/validate.middleware';
import { updateSettingsSchema } from '../validators/settings.validator';

const router = Router();

const requireSystemSettings = requirePermission(PERMISSION_CODES.SYSTEM_SETTINGS);

router.get(
  '/admin/settings',
  authenticate,
  adminReadRateLimiter,
  requireSystemSettings,
  controller.getSettings,
);

router.patch(
  '/admin/settings',
  authenticate,
  adminWriteRateLimiter,
  requireSystemSettings,
  validateBody(updateSettingsSchema),
  controller.updateSettings,
);

export default router;
