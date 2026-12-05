import { Router } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/property.controller';
import { authenticate } from '../middleware/auth.middleware';
import { adminReadRateLimiter, adminWriteRateLimiter } from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware';
import { houseIdParamSchema, listHousesQuerySchema, rejectHouseSchema, reviewHouseSchema, adminHideHouseSchema } from '../validators/property.validator';

const router = Router();
const requireHouseReview = requirePermission(PERMISSION_CODES.HOUSE_REVIEW);

router.get(
  '/admin/houses',
  authenticate,
  adminReadRateLimiter,
  requireHouseReview,
  validateQuery(listHousesQuerySchema),
  controller.listAllHousesForAdmin,
);
router.get(
  '/admin/houses/pending-review',
  authenticate,
  adminReadRateLimiter,
  requireHouseReview,
  validateQuery(listHousesQuerySchema),
  controller.listPendingHousesForReview,
);
router.get(
  '/admin/houses/:houseId',
  authenticate,
  adminReadRateLimiter,
  validateParams(houseIdParamSchema),
  requireHouseReview,
  controller.getHouse,
);
router.post(
  '/admin/houses/:houseId/review',
  authenticate,
  adminWriteRateLimiter,
  validateParams(houseIdParamSchema),
  requireHouseReview,
  validateBody(reviewHouseSchema),
  controller.reviewHouse,
);
router.post(
  '/admin/houses/:houseId/approve',
  authenticate,
  adminWriteRateLimiter,
  validateParams(houseIdParamSchema),
  requireHouseReview,
  controller.approveHouse,
);
router.post(
  '/admin/houses/:houseId/reject',
  authenticate,
  adminWriteRateLimiter,
  validateParams(houseIdParamSchema),
  requireHouseReview,
  validateBody(rejectHouseSchema),
  controller.rejectHouse,
);
router.post(
  '/admin/houses/:houseId/hide',
  authenticate,
  adminWriteRateLimiter,
  validateParams(houseIdParamSchema),
  requireHouseReview,
  validateBody(adminHideHouseSchema),
  controller.adminHideHouse,
);
router.post(
  '/admin/houses/:houseId/restore',
  authenticate,
  adminWriteRateLimiter,
  validateParams(houseIdParamSchema),
  requireHouseReview,
  controller.adminRestoreHouse,
);

export default router;
