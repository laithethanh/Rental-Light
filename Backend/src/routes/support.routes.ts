import { Router, type Request } from 'express';
import * as controller from '../controllers/support.controller';
import { PERMISSION_CODES } from '../constants/rbac';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  adminReadRateLimiter,
  adminWriteRateLimiter,
  publicReadRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware';
import { getResourceScope } from '../services/resourceScope.service';
import type { ResourceScope } from '../types/rbac';
import { appError } from '../utils/AppError';
import {
  createReportSchema,
  createReviewSchema,
  houseIdParamSchema,
  listActivityLogsQuerySchema,
  listAdminReportsQuerySchema,
  listAdminReviewsQuerySchema,
  listHouseReviewsQuerySchema,
  listMyReviewsQuerySchema,
  listPublicReviewsQuerySchema,
  listingSlugParamSchema,
  moderateReviewSchema,
  replyReviewSchema,
  reportIdParamSchema,
  reviewIdParamSchema,
  systemReportQuerySchema,
  updateReportStatusSchema,
  updateReviewSchema,
} from '../validators/support.validator';

const router = Router();

const selfScope = async (req: Request): Promise<ResourceScope> => {
  const userId = req.auth?.userId ?? 0;
  return { houseId: null, ownerUserIds: [userId], subjectUserIds: [userId] };
};

const houseScope = async (req: Request): Promise<ResourceScope> => {
  const houseId = Number(req.params.houseId);
  const scope = await getResourceScope(req, 'house', houseId);
  if (scope === null) throw appError('HOUSE_NOT_FOUND');
  return { ...scope, subjectUserIds: [] };
};

const reviewScope = async (req: Request): Promise<ResourceScope> => {
  const reviewId = Number(req.params.reviewId);
  const scope = await getResourceScope(req, 'review', reviewId);
  if (scope === null) throw appError('REVIEW_NOT_FOUND');
  return scope;
};

const requireReviewCreate = requirePermission(PERMISSION_CODES.REVIEW_CREATE, {
  resolveScope: selfScope,
});
const requireReviewUpdate = requirePermission(PERMISSION_CODES.REVIEW_CREATE, {
  resolveScope: reviewScope,
});
const requireReviewReply = requirePermission(PERMISSION_CODES.REVIEW_REPLY, {
  resolveScope: reviewScope,
});
const requireReviewReplyInHouse = requirePermission(PERMISSION_CODES.REVIEW_REPLY, {
  resolveScope: houseScope,
});
const requireReportCreate = requirePermission(PERMISSION_CODES.REPORT_CREATE, {
  resolveScope: selfScope,
});

router.post(
  '/reviews',
  authenticate,
  requireActiveUser,
  adminWriteRateLimiter,
  requireReviewCreate,
  validateBody(createReviewSchema),
  controller.createReview,
);
router.get(
  '/me/reviews',
  authenticate,
  requireActiveUser,
  adminReadRateLimiter,
  requireReviewCreate,
  validateQuery(listMyReviewsQuerySchema),
  controller.listMyReviews,
);
router.patch(
  '/reviews/:reviewId',
  authenticate,
  requireActiveUser,
  adminWriteRateLimiter,
  validateParams(reviewIdParamSchema),
  requireReviewUpdate,
  validateBody(updateReviewSchema),
  controller.updateReview,
);
router.post(
  '/reviews/:reviewId/reply',
  authenticate,
  requireActiveUser,
  adminWriteRateLimiter,
  validateParams(reviewIdParamSchema),
  requireReviewReply,
  validateBody(replyReviewSchema),
  controller.replyReview,
);
router.get(
  '/houses/:houseId/reviews',
  authenticate,
  requireActiveUser,
  adminReadRateLimiter,
  validateParams(houseIdParamSchema),
  requireReviewReplyInHouse,
  validateQuery(listHouseReviewsQuerySchema),
  controller.listHouseReviews,
);
router.get(
  '/public/listings/:slug/reviews',
  publicReadRateLimiter,
  validateParams(listingSlugParamSchema),
  validateQuery(listPublicReviewsQuerySchema),
  controller.listPublicListingReviews,
);
router.get(
  '/public/houses/:houseId/reviews',
  publicReadRateLimiter,
  validateParams(houseIdParamSchema),
  validateQuery(listPublicReviewsQuerySchema),
  controller.listPublicHouseReviews,
);
router.post(
  '/reports',
  authenticate,
  requireActiveUser,
  adminWriteRateLimiter,
  requireReportCreate,
  validateBody(createReportSchema),
  controller.createReport,
);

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
