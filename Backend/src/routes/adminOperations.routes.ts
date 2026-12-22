import { Router } from 'express';
import * as controller from '../controllers/adminOperations.controller';
import { PERMISSION_CODES } from '../constants/rbac';
import { authenticate } from '../middleware/auth.middleware';
import { adminReadRateLimiter } from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { validateParams, validateQuery } from '../middleware/validate.middleware';
import {
  adminBillParamSchema,
  adminContractParamSchema,
  adminDepositParamSchema,
  adminMaintenanceParamSchema,
  adminPaymentParamSchema,
  adminSettlementParamSchema,
  listAdminBillsQuerySchema,
  listAdminContractsQuerySchema,
  listAdminDepositsQuerySchema,
  listAdminMaintenanceQuerySchema,
  listAdminPaymentsQuerySchema,
  listAdminSettlementsQuerySchema,
} from '../validators/adminOperations.validator';

const router = Router();

router.get(
  '/admin/payments',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.PAYMENT_VIEW),
  validateQuery(listAdminPaymentsQuerySchema),
  controller.listAdminPayments,
);
router.get(
  '/admin/payments/:paymentId',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.PAYMENT_VIEW),
  validateParams(adminPaymentParamSchema),
  controller.getAdminPaymentDetail,
);

router.get(
  '/admin/contracts',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.CONTRACT_VIEW),
  validateQuery(listAdminContractsQuerySchema),
  controller.listAdminContracts,
);
router.get(
  '/admin/contracts/:contractId',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.CONTRACT_VIEW),
  validateParams(adminContractParamSchema),
  controller.getAdminContractDetail,
);

router.get(
  '/admin/deposits',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.DEPOSIT_VIEW),
  validateQuery(listAdminDepositsQuerySchema),
  controller.listAdminDeposits,
);
router.get(
  '/admin/deposits/:depositId',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.DEPOSIT_VIEW),
  validateParams(adminDepositParamSchema),
  controller.getAdminDepositDetail,
);

router.get(
  '/admin/settlements',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.CONTRACT_VIEW),
  validateQuery(listAdminSettlementsQuerySchema),
  controller.listAdminSettlements,
);
router.get(
  '/admin/settlements/:settlementId',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.CONTRACT_VIEW),
  validateParams(adminSettlementParamSchema),
  controller.getAdminSettlementDetail,
);

router.get(
  '/admin/maintenance-requests',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.MAINTENANCE_VIEW),
  validateQuery(listAdminMaintenanceQuerySchema),
  controller.listAdminMaintenance,
);
router.get(
  '/admin/maintenance-requests/:requestId',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.MAINTENANCE_VIEW),
  validateParams(adminMaintenanceParamSchema),
  controller.getAdminMaintenanceDetail,
);

router.get(
  '/admin/bills',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.BILL_VIEW),
  validateQuery(listAdminBillsQuerySchema),
  controller.listAdminBills,
);
router.get(
  '/admin/bills/:billId',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.BILL_VIEW),
  validateParams(adminBillParamSchema),
  controller.getAdminBillDetail,
);

export default router;
