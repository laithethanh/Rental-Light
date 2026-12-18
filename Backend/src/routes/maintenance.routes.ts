import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/maintenance.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  maintenanceReadRateLimiter,
  maintenanceWriteRateLimiter,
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
  addMaintenanceImagesSchema,
  assignMaintenanceRequestSchema,
  chargeMaintenanceToTenantSchema,
  createMaintenanceCommentSchema,
  createMaintenanceRequestSchema,
  listHouseMaintenanceRequestsQuerySchema,
  listMyMaintenanceRequestsQuerySchema,
  maintenanceHouseParamSchema,
  maintenanceRequestParamSchema,
  updateMaintenanceStatusSchema,
} from '../validators/maintenance.validator';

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

const contractScope = async (req: Request): Promise<ResourceScope> => {
  const scope = await getResourceScope(req, 'contract', Number(req.body.contractId));

  if (scope === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return scope;
};

const maintenanceScope = async (req: Request): Promise<ResourceScope> => {
  const scope = await getResourceScope(
    req,
    'maintenance_request',
    Number(req.params.requestId),
  );

  if (scope === null) {
    throw appError('MAINTENANCE_NOT_FOUND');
  }

  return scope;
};

const requireCreate = requirePermission(PERMISSION_CODES.MAINTENANCE_CREATE, {
  resolveScope: contractScope,
});
const requireViewSelf = requirePermission(PERMISSION_CODES.MAINTENANCE_VIEW, {
  resolveScope: selfScope,
});
const requireViewHouse = requirePermission(PERMISSION_CODES.MAINTENANCE_VIEW, {
  resolveScope: houseScope,
});
const requireViewRequest = requirePermission(PERMISSION_CODES.MAINTENANCE_VIEW, {
  resolveScope: maintenanceScope,
});
const requireManageRequest = requirePermission(PERMISSION_CODES.MAINTENANCE_MANAGE, {
  resolveScope: maintenanceScope,
});
const requireBillManageRequest = requirePermission(PERMISSION_CODES.BILL_MANAGE, {
  resolveScope: maintenanceScope,
});
const requireCancel = requirePermission(PERMISSION_CODES.MAINTENANCE_CREATE, {
  resolveScope: maintenanceScope,
});
const requireRequestLandlordActive = requireLandlordActive(maintenanceScope);

router.post(
  '/maintenance-requests',
  authenticate,
  requireActiveUser,
  maintenanceWriteRateLimiter,
  validateBody(createMaintenanceRequestSchema),
  requireCreate,
  controller.createMaintenanceRequest,
);

router.get(
  '/me/maintenance-requests',
  authenticate,
  requireActiveUser,
  maintenanceReadRateLimiter,
  requireViewSelf,
  validateQuery(listMyMaintenanceRequestsQuerySchema),
  controller.listMyMaintenanceRequests,
);

router.get(
  '/houses/:houseId/maintenance-requests',
  authenticate,
  requireActiveUser,
  maintenanceReadRateLimiter,
  validateParams(maintenanceHouseParamSchema),
  requireViewHouse,
  validateQuery(listHouseMaintenanceRequestsQuerySchema),
  controller.listHouseMaintenanceRequests,
);

router.get(
  '/maintenance-requests/:requestId',
  authenticate,
  requireActiveUser,
  maintenanceReadRateLimiter,
  validateParams(maintenanceRequestParamSchema),
  requireViewRequest,
  controller.getMaintenanceRequest,
);

router.post(
  '/maintenance-requests/:requestId/assign',
  authenticate,
  requireActiveUser,
  maintenanceWriteRateLimiter,
  validateParams(maintenanceRequestParamSchema),
  requireManageRequest,
  requireRequestLandlordActive,
  validateBody(assignMaintenanceRequestSchema),
  controller.assignMaintenanceRequest,
);

router.post(
  '/maintenance-requests/:requestId/status',
  authenticate,
  requireActiveUser,
  maintenanceWriteRateLimiter,
  validateParams(maintenanceRequestParamSchema),
  requireManageRequest,
  requireRequestLandlordActive,
  validateBody(updateMaintenanceStatusSchema),
  controller.updateMaintenanceStatus,
);

router.post(
  '/maintenance-requests/:requestId/cancel',
  authenticate,
  requireActiveUser,
  maintenanceWriteRateLimiter,
  validateParams(maintenanceRequestParamSchema),
  requireCancel,
  controller.cancelMaintenanceRequest,
);

router.post(
  '/maintenance-requests/:requestId/comments',
  authenticate,
  requireActiveUser,
  maintenanceWriteRateLimiter,
  validateParams(maintenanceRequestParamSchema),
  requireViewRequest,
  validateBody(createMaintenanceCommentSchema),
  controller.addMaintenanceComment,
);

router.post(
  '/maintenance-requests/:requestId/images',
  authenticate,
  requireActiveUser,
  maintenanceWriteRateLimiter,
  validateParams(maintenanceRequestParamSchema),
  requireAnyPermission(
    [PERMISSION_CODES.MAINTENANCE_CREATE, PERMISSION_CODES.MAINTENANCE_MANAGE],
    maintenanceScope,
  ),
  validateBody(addMaintenanceImagesSchema),
  controller.addMaintenanceImages,
);

router.post(
  '/maintenance-requests/:requestId/charge-tenant',
  authenticate,
  requireActiveUser,
  maintenanceWriteRateLimiter,
  validateParams(maintenanceRequestParamSchema),
  requireManageRequest,
  requireRequestLandlordActive,
  requireBillManageRequest,
  validateBody(chargeMaintenanceToTenantSchema),
  controller.chargeMaintenanceToTenant,
);

export default router;
