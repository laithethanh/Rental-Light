import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/payment.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  paymentReadRateLimiter,
  paymentWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middleware/validate.middleware';
import { getResourceScope } from '../services/resourceScope.service';
import type { ResourceScope } from '../types/rbac';
import { appError } from '../utils/AppError';
import {
  createCashPaymentSchema,
  createPaymentSchema,
  housePaymentParamSchema,
  listHousePaymentsQuerySchema,
  listMyPaymentsQuerySchema,
  paymentIdParamSchema,
  rejectPaymentSchema,
} from '../validators/payment.validator';

const router = Router();

const selfScope = async (req: Request): Promise<ResourceScope> => {
  const userId = req.auth?.userId ?? 0;
  return { houseId: null, ownerUserIds: [userId], subjectUserIds: [userId] };
};

const houseScope = async (req: Request): Promise<ResourceScope> => {
  const houseId = Number(req.params.houseId);
  const scope = await getResourceScope(req, 'house', houseId);

  if (scope === null) {
    throw appError('HOUSE_NOT_FOUND');
  }

  return { ...scope, subjectUserIds: [] };
};

const paymentScope = async (req: Request): Promise<ResourceScope> => {
  const paymentId = Number(req.params.paymentId);
  const scope = await getResourceScope(req, 'payment', paymentId);

  if (scope === null) {
    throw appError('PAYMENT_NOT_FOUND');
  }

  return scope;
};

const requireCreate = requirePermission(PERMISSION_CODES.PAYMENT_CREATE, {
  resolveScope: selfScope,
});
const requireViewSelf = requirePermission(PERMISSION_CODES.PAYMENT_VIEW, {
  resolveScope: selfScope,
});
const requireViewHouse = requirePermission(PERMISSION_CODES.PAYMENT_VIEW, {
  resolveScope: houseScope,
});
const requireViewDetail = requirePermission(PERMISSION_CODES.PAYMENT_VIEW, {
  resolveScope: paymentScope,
});
const requireConfirm = requirePermission(PERMISSION_CODES.PAYMENT_CONFIRM, {
  resolveScope: paymentScope,
});
const requireConfirmHouse = requirePermission(PERMISSION_CODES.PAYMENT_CONFIRM, {
  resolveScope: houseScope,
});
const requireCancel = requirePermission(PERMISSION_CODES.PAYMENT_CREATE, {
  resolveScope: paymentScope,
});

router.post(
  '/payments',
  authenticate,
  requireActiveUser,
  paymentWriteRateLimiter,
  requireCreate,
  validateBody(createPaymentSchema),
  controller.createPayment,
);

router.get(
  '/me/payments',
  authenticate,
  requireActiveUser,
  paymentReadRateLimiter,
  requireViewSelf,
  validateQuery(listMyPaymentsQuerySchema),
  controller.listMyPayments,
);

router.get(
  '/houses/:houseId/payments',
  authenticate,
  requireActiveUser,
  paymentReadRateLimiter,
  validateParams(housePaymentParamSchema),
  requireViewHouse,
  validateQuery(listHousePaymentsQuerySchema),
  controller.listHousePayments,
);

router.post(
  '/houses/:houseId/payments/cash',
  authenticate,
  requireActiveUser,
  paymentWriteRateLimiter,
  validateParams(housePaymentParamSchema),
  requireConfirmHouse,
  validateBody(createCashPaymentSchema),
  controller.createCashPayment,
);

router.get(
  '/payments/:paymentId',
  authenticate,
  requireActiveUser,
  paymentReadRateLimiter,
  validateParams(paymentIdParamSchema),
  requireViewDetail,
  controller.getPayment,
);

router.post(
  '/payments/:paymentId/confirm',
  authenticate,
  requireActiveUser,
  paymentWriteRateLimiter,
  validateParams(paymentIdParamSchema),
  requireConfirm,
  controller.confirmPayment,
);

router.post(
  '/payments/:paymentId/reject',
  authenticate,
  requireActiveUser,
  paymentWriteRateLimiter,
  validateParams(paymentIdParamSchema),
  requireConfirm,
  validateBody(rejectPaymentSchema),
  controller.rejectPayment,
);

router.post(
  '/payments/:paymentId/cancel',
  authenticate,
  requireActiveUser,
  paymentWriteRateLimiter,
  validateParams(paymentIdParamSchema),
  requireCancel,
  controller.cancelPayment,
);

export default router;
