import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/finance.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  adminReadRateLimiter,
  adminWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middleware/validate.middleware';
import type { ResourceScope } from '../types/rbac';
import {
  createLandlordPayoutSchema,
  createPaymentRefundSchema,
  listLandlordPayoutsQuerySchema,
  listMyPayoutRecoveriesQuerySchema,
  listMyPayoutsQuerySchema,
  listPaymentRefundsQuerySchema,
  listPayoutRecoveriesQuerySchema,
  paymentRefundIdParamSchema,
  payoutIdParamSchema,
  payoutLandlordParamSchema,
  payoutRecoveryIdParamSchema,
  updateLandlordPayoutStatusSchema,
  updatePaymentRefundStatusSchema,
  updatePayoutRecoveryStatusSchema,
} from '../validators/finance.validator';

const router = Router();

const selfScope = async (req: Request): Promise<ResourceScope> => {
  const userId = req.auth?.userId ?? 0;
  return { houseId: null, ownerUserIds: [userId], subjectUserIds: [userId] };
};

const requireRefundManage = requirePermission(PERMISSION_CODES.PAYMENT_REFUND);
const requirePayoutView = requirePermission(PERMISSION_CODES.PAYOUT_VIEW);
const requirePayoutManage = requirePermission(PERMISSION_CODES.PAYOUT_MANAGE);
const requireMyPayoutView = requirePermission(PERMISSION_CODES.PAYOUT_VIEW, {
  resolveScope: selfScope,
});

router.post(
  '/admin/payment-refunds',
  authenticate,
  adminWriteRateLimiter,
  requireRefundManage,
  validateBody(createPaymentRefundSchema),
  controller.createPaymentRefund,
);
router.get(
  '/admin/payment-refunds',
  authenticate,
  adminReadRateLimiter,
  requireRefundManage,
  validateQuery(listPaymentRefundsQuerySchema),
  controller.listPaymentRefunds,
);
router.get(
  '/admin/payment-refunds/:refundId',
  authenticate,
  adminReadRateLimiter,
  requireRefundManage,
  validateParams(paymentRefundIdParamSchema),
  controller.getPaymentRefund,
);
router.patch(
  '/admin/payment-refunds/:refundId/status',
  authenticate,
  adminWriteRateLimiter,
  requireRefundManage,
  validateParams(paymentRefundIdParamSchema),
  validateBody(updatePaymentRefundStatusSchema),
  controller.updatePaymentRefundStatus,
);

router.post(
  '/admin/landlords/:userId/payouts',
  authenticate,
  adminWriteRateLimiter,
  requirePayoutManage,
  validateParams(payoutLandlordParamSchema),
  validateBody(createLandlordPayoutSchema),
  controller.createLandlordPayout,
);
router.get(
  '/admin/payouts',
  authenticate,
  adminReadRateLimiter,
  requirePayoutView,
  validateQuery(listLandlordPayoutsQuerySchema),
  controller.listLandlordPayouts,
);
router.get(
  '/admin/payouts/:payoutId',
  authenticate,
  adminReadRateLimiter,
  requirePayoutView,
  validateParams(payoutIdParamSchema),
  controller.getLandlordPayout,
);
router.patch(
  '/admin/payouts/:payoutId/status',
  authenticate,
  adminWriteRateLimiter,
  requirePayoutManage,
  validateParams(payoutIdParamSchema),
  validateBody(updateLandlordPayoutStatusSchema),
  controller.updateLandlordPayoutStatus,
);

router.get(
  '/admin/payout-recoveries',
  authenticate,
  adminReadRateLimiter,
  requirePayoutView,
  validateQuery(listPayoutRecoveriesQuerySchema),
  controller.listPayoutRecoveries,
);
router.get(
  '/admin/payout-recoveries/:recoveryId',
  authenticate,
  adminReadRateLimiter,
  requirePayoutView,
  validateParams(payoutRecoveryIdParamSchema),
  controller.getPayoutRecovery,
);
router.patch(
  '/admin/payout-recoveries/:recoveryId/status',
  authenticate,
  adminWriteRateLimiter,
  requirePayoutManage,
  validateParams(payoutRecoveryIdParamSchema),
  validateBody(updatePayoutRecoveryStatusSchema),
  controller.updatePayoutRecoveryStatus,
);

router.get(
  '/me/payouts',
  authenticate,
  requireActiveUser,
  adminReadRateLimiter,
  requireMyPayoutView,
  validateQuery(listMyPayoutsQuerySchema),
  controller.listMyPayouts,
);
router.get(
  '/me/payouts/:payoutId',
  authenticate,
  requireActiveUser,
  adminReadRateLimiter,
  requireMyPayoutView,
  validateParams(payoutIdParamSchema),
  controller.getMyPayout,
);
router.get(
  '/me/payout-recoveries',
  authenticate,
  requireActiveUser,
  adminReadRateLimiter,
  requireMyPayoutView,
  validateQuery(listMyPayoutRecoveriesQuerySchema),
  controller.listMyPayoutRecoveries,
);

export default router;
