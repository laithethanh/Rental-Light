import { Router } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/subscription.controller';
import { authenticate } from '../middleware/auth.middleware';
import {
  adminReadRateLimiter,
  adminWriteRateLimiter,
  paymentWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import {
  validateParams,
  validateQuery,
} from '../middleware/validate.middleware';
import {
  listAdminSubscriptionInvoicesQuerySchema,
  listAdminSubscriptionsQuerySchema,
  subscriptionHouseParamSchema,
  subscriptionIdParamSchema,
  subscriptionInvoiceParamSchema,
  syncSubscriptionsQuerySchema,
} from '../validators/subscription.validator';

const router = Router();

const requireSubscriptionView = requirePermission(
  PERMISSION_CODES.SUBSCRIPTION_VIEW,
  { allowAnyScope: true },
);
const requireSubscriptionManage = requirePermission(
  PERMISSION_CODES.SUBSCRIPTION_MANAGE,
);

router.get(
  '/landlord/subscription-pricing',
  authenticate,
  requireSubscriptionView,
  controller.getSubscriptionPricing,
);

router.get(
  '/landlord/subscriptions',
  authenticate,
  requireSubscriptionView,
  controller.listLandlordSubscriptions,
);

router.get(
  '/landlord/subscriptions/:houseId',
  authenticate,
  validateParams(subscriptionHouseParamSchema),
  requireSubscriptionView,
  controller.getLandlordSubscription,
);

router.post(
  '/landlord/subscription-invoices/:invoiceId/pay',
  authenticate,
  paymentWriteRateLimiter,
  validateParams(subscriptionInvoiceParamSchema),
  requireSubscriptionView,
  controller.payInvoice,
);

router.post(
  '/admin/subscriptions/sync',
  authenticate,
  adminWriteRateLimiter,
  requireSubscriptionManage,
  validateQuery(syncSubscriptionsQuerySchema),
  controller.syncSubscriptions,
);

router.get(
  '/admin/subscriptions',
  authenticate,
  adminReadRateLimiter,
  requireSubscriptionManage,
  validateQuery(listAdminSubscriptionsQuerySchema),
  controller.listAdminSubscriptions,
);

router.get(
  '/admin/subscription-invoices',
  authenticate,
  adminReadRateLimiter,
  requireSubscriptionManage,
  validateQuery(listAdminSubscriptionInvoicesQuerySchema),
  controller.listAdminSubscriptionInvoices,
);

router.get(
  '/admin/subscriptions/:subscriptionId',
  authenticate,
  adminReadRateLimiter,
  validateParams(subscriptionIdParamSchema),
  requireSubscriptionManage,
  controller.getAdminSubscription,
);

export default router;
