import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/deposit.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  depositReadRateLimiter,
  depositWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requireAnyPermission } from '../middleware/requireAnyPermission';
import { requirePermission } from '../middleware/requirePermission';
import { requireLandlordActive } from '../middleware/requireLandlordActive';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middleware/validate.middleware';
import { getResourceScope } from '../services/resourceScope.service';
import type { ResourceScope } from '../types/rbac';
import { appError } from '../utils/AppError';
import {
  createHouseDepositSchema,
  createRefundTransferSchema,
  createRoomDepositSchema,
  depositIdParamSchema,
  forfeitDepositSchema,
  houseDepositParamSchema,
  listHouseDepositsQuerySchema,
  listMyDepositsQuerySchema,
  refundTransferIdParamSchema,
  roomDepositParamSchema,
  updateRefundTransferSchema,
} from '../validators/deposit.validator';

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

const depositScope = async (req: Request): Promise<ResourceScope> => {
  const depositId = Number(req.params.depositId);
  const scope = await getResourceScope(req, 'deposit', depositId);

  if (scope === null) {
    throw appError('DEPOSIT_NOT_FOUND');
  }

  return scope;
};

const refundTransferScope = async (req: Request): Promise<ResourceScope> => {
  const transferId = Number(req.params.transferId);
  const scope = await getResourceScope(req, 'refund_transfer', transferId);

  if (scope === null) {
    throw appError('REFUND_TRANSFER_NOT_FOUND');
  }

  return scope;
};

const requireCreate = requirePermission(PERMISSION_CODES.DEPOSIT_CREATE, {
  resolveScope: selfScope,
});
const requireViewSelf = requirePermission(PERMISSION_CODES.DEPOSIT_VIEW, {
  resolveScope: selfScope,
});
const requireViewHouse = requirePermission(PERMISSION_CODES.DEPOSIT_VIEW, {
  resolveScope: houseScope,
});
const requireViewDetail = requirePermission(PERMISSION_CODES.DEPOSIT_VIEW, {
  resolveScope: depositScope,
});
const requireManage = requirePermission(PERMISSION_CODES.DEPOSIT_MANAGE, {
  resolveScope: depositScope,
});
const requireManageTransfer = requirePermission(PERMISSION_CODES.DEPOSIT_MANAGE, {
  resolveScope: refundTransferScope,
});
const requireCancel = requireAnyPermission(
  [PERMISSION_CODES.DEPOSIT_CREATE, PERMISSION_CODES.DEPOSIT_MANAGE],
  depositScope,
);
const requireCreateForHouse = requirePermission(PERMISSION_CODES.DEPOSIT_MANAGE, {
  resolveScope: houseScope,
});
const requireHouseLandlordActive = requireLandlordActive(houseScope);
const requireDepositLandlordActive = requireLandlordActive(depositScope);
const requireRefundTransferLandlordActive = requireLandlordActive(refundTransferScope);

router.post(
  '/rooms/:roomId/deposits',
  authenticate,
  requireActiveUser,
  depositWriteRateLimiter,
  validateParams(roomDepositParamSchema),
  requireCreate,
  validateBody(createRoomDepositSchema),
  controller.createRoomDeposit,
);

router.post(
  '/houses/:houseId/deposits',
  authenticate,
  requireActiveUser,
  depositWriteRateLimiter,
  validateParams(houseDepositParamSchema),
  requireCreateForHouse,
  requireHouseLandlordActive,
  validateBody(createHouseDepositSchema),
  controller.createHouseDeposit,
);

router.get(
  '/me/deposits',
  authenticate,
  requireActiveUser,
  depositReadRateLimiter,
  requireViewSelf,
  validateQuery(listMyDepositsQuerySchema),
  controller.listMyDeposits,
);

router.get(
  '/houses/:houseId/deposits',
  authenticate,
  requireActiveUser,
  depositReadRateLimiter,
  validateParams(houseDepositParamSchema),
  requireViewHouse,
  validateQuery(listHouseDepositsQuerySchema),
  controller.listHouseDeposits,
);

router.get(
  '/houses/:houseId/deposits/counts',
  authenticate,
  requireActiveUser,
  depositReadRateLimiter,
  validateParams(houseDepositParamSchema),
  requireViewHouse,
  controller.getHouseDepositCounts,
);

router.get(
  '/deposits/:depositId',
  authenticate,
  requireActiveUser,
  depositReadRateLimiter,
  validateParams(depositIdParamSchema),
  requireViewDetail,
  controller.getDeposit,
);

router.post(
  '/deposits/:depositId/cancel',
  authenticate,
  requireActiveUser,
  depositWriteRateLimiter,
  validateParams(depositIdParamSchema),
  requireCancel,
  controller.cancelDeposit,
);

router.post(
  '/deposits/:depositId/forfeit',
  authenticate,
  requireActiveUser,
  depositWriteRateLimiter,
  validateParams(depositIdParamSchema),
  requireManage,
  requireDepositLandlordActive,
  validateBody(forfeitDepositSchema),
  controller.forfeitDeposit,
);

router.post(
  '/deposits/:depositId/refund-transfers',
  authenticate,
  requireActiveUser,
  depositWriteRateLimiter,
  validateParams(depositIdParamSchema),
  requireManage,
  requireDepositLandlordActive,
  validateBody(createRefundTransferSchema),
  controller.createRefundTransfer,
);

router.patch(
  '/refund-transfers/:transferId',
  authenticate,
  requireActiveUser,
  depositWriteRateLimiter,
  validateParams(refundTransferIdParamSchema),
  requireManageTransfer,
  requireRefundTransferLandlordActive,
  validateBody(updateRefundTransferSchema),
  controller.updateRefundTransfer,
);

export default router;
