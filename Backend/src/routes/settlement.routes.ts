import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/settlement.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  contractReadRateLimiter,
  contractWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { requireLandlordActive } from '../middleware/requireLandlordActive';
import {
  validateBody,
  validateParams,
} from '../middleware/validate.middleware';
import { getResourceScope } from '../services/resourceScope.service';
import type { ResourceScope } from '../types/rbac';
import { appError } from '../utils/AppError';
import {
  contractSettlementParamSchema,
  createSettlementSchema,
  settlementParamSchema,
  updateSettlementSchema,
} from '../validators/settlement.validator';

const router = Router();

const contractScope = async (req: Request): Promise<ResourceScope> => {
  const scope = await getResourceScope(req, 'contract', Number(req.params.contractId));

  if (scope === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return scope;
};

const settlementScope = async (req: Request): Promise<ResourceScope> => {
  const scope = await getResourceScope(
    req,
    'contract_settlement',
    Number(req.params.settlementId),
  );

  if (scope === null) {
    throw appError('SETTLEMENT_NOT_FOUND');
  }

  return scope;
};

const requireView = requirePermission(PERMISSION_CODES.CONTRACT_VIEW, {
  resolveScope: contractScope,
});
const requireManageByContract = requirePermission(PERMISSION_CODES.SETTLEMENT_MANAGE, {
  resolveScope: contractScope,
});
const requireManage = requirePermission(PERMISSION_CODES.SETTLEMENT_MANAGE, {
  resolveScope: settlementScope,
});
const requireContractLandlordActive = requireLandlordActive(contractScope);
const requireSettlementLandlordActive = requireLandlordActive(settlementScope);

router.get(
  '/contracts/:contractId/settlement',
  authenticate,
  requireActiveUser,
  contractReadRateLimiter,
  validateParams(contractSettlementParamSchema),
  requireView,
  controller.getContractSettlement,
);

router.post(
  '/contracts/:contractId/settlement',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractSettlementParamSchema),
  requireManageByContract,
  requireContractLandlordActive,
  validateBody(createSettlementSchema),
  controller.createSettlement,
);

router.patch(
  '/settlements/:settlementId',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(settlementParamSchema),
  requireManage,
  requireSettlementLandlordActive,
  validateBody(updateSettlementSchema),
  controller.updateSettlement,
);

router.post(
  '/settlements/:settlementId/confirm',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(settlementParamSchema),
  requireManage,
  requireSettlementLandlordActive,
  controller.confirmSettlement,
);

router.post(
  '/settlements/:settlementId/complete',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(settlementParamSchema),
  requireManage,
  requireSettlementLandlordActive,
  controller.completeSettlement,
);

export default router;
