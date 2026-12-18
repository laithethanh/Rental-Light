import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/moveOut.controller';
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
  contractMoveOutParamSchema,
  createMoveOutRequestSchema,
  moveOutRequestParamSchema,
  rejectMoveOutRequestSchema,
} from '../validators/moveOut.validator';

const router = Router();

const contractScope = async (req: Request): Promise<ResourceScope> => {
  const scope = await getResourceScope(req, 'contract', Number(req.params.contractId));

  if (scope === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return scope;
};

const requestScope = async (req: Request): Promise<ResourceScope> => {
  const scope = await getResourceScope(
    req,
    'move_out_request',
    Number(req.params.requestId),
  );

  if (scope === null) {
    throw appError('MOVE_OUT_REQUEST_NOT_FOUND');
  }

  return scope;
};

const requireCreate = requirePermission(PERMISSION_CODES.MOVE_OUT_CREATE, {
  resolveScope: contractScope,
});
const requireView = requirePermission(PERMISSION_CODES.CONTRACT_VIEW, {
  resolveScope: contractScope,
});
const requireCancel = requirePermission(PERMISSION_CODES.MOVE_OUT_CREATE, {
  resolveScope: requestScope,
});
const requireHandle = requirePermission(PERMISSION_CODES.MOVE_OUT_HANDLE, {
  resolveScope: requestScope,
});
const requireRequestLandlordActive = requireLandlordActive(requestScope);

router.post(
  '/contracts/:contractId/move-out-requests',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractMoveOutParamSchema),
  requireCreate,
  validateBody(createMoveOutRequestSchema),
  controller.createMoveOutRequest,
);

router.get(
  '/contracts/:contractId/move-out-requests',
  authenticate,
  requireActiveUser,
  contractReadRateLimiter,
  validateParams(contractMoveOutParamSchema),
  requireView,
  controller.listMoveOutRequests,
);

router.post(
  '/move-out-requests/:requestId/cancel',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(moveOutRequestParamSchema),
  requireCancel,
  controller.cancelMoveOutRequest,
);

router.post(
  '/move-out-requests/:requestId/approve',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(moveOutRequestParamSchema),
  requireHandle,
  requireRequestLandlordActive,
  controller.approveMoveOutRequest,
);

router.post(
  '/move-out-requests/:requestId/reject',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(moveOutRequestParamSchema),
  requireHandle,
  requireRequestLandlordActive,
  validateBody(rejectMoveOutRequestSchema),
  controller.rejectMoveOutRequest,
);

export default router;
