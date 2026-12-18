import { Router } from 'express';
import * as controller from '../controllers/support.controller';
import { PERMISSION_CODES } from '../constants/rbac';
import { authenticate } from '../middleware/auth.middleware';
import {
  adminReadRateLimiter,
  adminWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware';
import {
  listActivityLogsQuerySchema,
  listAdminReportsQuerySchema,
  listAdminReviewsQuerySchema,
  moderateReviewSchema,
  reportIdParamSchema,
  reviewIdParamSchema,
  systemReportQuerySchema,
  updateReportStatusSchema,
} from '../validators/support.validator';

const router = Router();

router.get(
  '/admin/reports',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.REPORT_MODERATE),
  validateQuery(listAdminReportsQuerySchema),
  controller.listReports,
);
router.get(
  '/admin/reports/:reportId',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.REPORT_MODERATE),
  validateParams(reportIdParamSchema),
  controller.getReport,
);
router.patch(
  '/admin/reports/:reportId/status',
  authenticate,
  adminWriteRateLimiter,
  requirePermission(PERMISSION_CODES.REPORT_MODERATE),
  validateParams(reportIdParamSchema),
  validateBody(updateReportStatusSchema),
  controller.updateReportStatus,
);

router.get(
  '/admin/reviews',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.REVIEW_MODERATE),
  validateQuery(listAdminReviewsQuerySchema),
  controller.listReviews,
);
router.patch(
  '/admin/reviews/:reviewId/status',
  authenticate,
  adminWriteRateLimiter,
  requirePermission(PERMISSION_CODES.REVIEW_MODERATE),
  validateParams(reviewIdParamSchema),
  validateBody(moderateReviewSchema),
  controller.moderateReview,
);

router.get(
  '/admin/activity-logs',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.SYSTEM_LOG_VIEW),
  validateQuery(listActivityLogsQuerySchema),
  controller.listActivityLogs,
);

router.get(
  '/admin/system-report',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.SYSTEM_REPORT_VIEW),
  validateQuery(systemReportQuerySchema),
  controller.getSystemReport,
);

export default router;
