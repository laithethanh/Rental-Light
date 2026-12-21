import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/rentalRequest.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  rentalRequestReadRateLimiter,
  rentalRequestWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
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
  createRentalRequestSchema,
  houseRentalRequestParamSchema,
  listHouseRentalRequestsQuerySchema,
  listMyRentalRequestsQuerySchema,
  rejectRentalRequestSchema,
  rentalRequestIdParamSchema,
  roomRentalRequestParamSchema,
} from '../validators/rentalRequest.validator';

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

const rentalRequestScope = async (req: Request): Promise<ResourceScope> => {
  const requestId = Number(req.params.requestId);
  const scope = await getResourceScope(req, 'rental_request', requestId);

  if (scope === null) {
    throw appError('RENTAL_REQUEST_NOT_FOUND');
  }

  return scope;
};

const requireCreate = requirePermission(PERMISSION_CODES.REQUEST_CREATE, {
  resolveScope: selfScope,
});
const requireViewSelf = requirePermission(PERMISSION_CODES.REQUEST_VIEW, {
  resolveScope: selfScope,
});
const requireViewHouse = requirePermission(PERMISSION_CODES.REQUEST_VIEW, {
  resolveScope: houseScope,
});
const requireHandle = requirePermission(PERMISSION_CODES.REQUEST_HANDLE, {
  resolveScope: rentalRequestScope,
});
const requireCancel = requirePermission(PERMISSION_CODES.REQUEST_CREATE, {
  resolveScope: rentalRequestScope,
});
const requireRequestLandlordActive = requireLandlordActive(rentalRequestScope);

router.post(
  '/rooms/:roomId/rental-requests',
  authenticate,
  requireActiveUser,
  rentalRequestWriteRateLimiter,
  validateParams(roomRentalRequestParamSchema),
  requireCreate,
  validateBody(createRentalRequestSchema),
  controller.createRentalRequest,
);

router.get(
  '/me/rental-requests',
  authenticate,
  requireActiveUser,
  rentalRequestReadRateLimiter,
  requireViewSelf,
  validateQuery(listMyRentalRequestsQuerySchema),
  controller.listMyRentalRequests,
);

router.get(
  '/houses/:houseId/rental-requests',
  authenticate,
  requireActiveUser,
  rentalRequestReadRateLimiter,
  validateParams(houseRentalRequestParamSchema),
  requireViewHouse,
  validateQuery(listHouseRentalRequestsQuerySchema),
  controller.listHouseRentalRequests,
);

router.get(
  '/houses/:houseId/rental-requests/counts',
  authenticate,
  requireActiveUser,
  rentalRequestReadRateLimiter,
  validateParams(houseRentalRequestParamSchema),
  requireViewHouse,
  validateQuery(listHouseRentalRequestsQuerySchema),
  controller.getHouseRentalRequestCounts,
);

router.post(
  '/rental-requests/:requestId/cancel',
  authenticate,
  requireActiveUser,
  rentalRequestWriteRateLimiter,
  validateParams(rentalRequestIdParamSchema),
  requireCancel,
  controller.cancelRentalRequest,
);

router.post(
  '/rental-requests/:requestId/confirm',
  authenticate,
  requireActiveUser,
  rentalRequestWriteRateLimiter,
  validateParams(rentalRequestIdParamSchema),
  requireHandle,
  requireRequestLandlordActive,
  controller.confirmRentalRequest,
);

router.post(
  '/rental-requests/:requestId/reject',
  authenticate,
  requireActiveUser,
  rentalRequestWriteRateLimiter,
  validateParams(rentalRequestIdParamSchema),
  requireHandle,
  requireRequestLandlordActive,
  validateBody(rejectRentalRequestSchema),
  controller.rejectRentalRequest,
);

router.post(
  '/rental-requests/:requestId/mark-viewed',
  authenticate,
  requireActiveUser,
  rentalRequestWriteRateLimiter,
  validateParams(rentalRequestIdParamSchema),
  requireHandle,
  requireRequestLandlordActive,
  controller.markRentalRequestViewed,
);

router.post(
  '/rental-requests/:requestId/mark-no-show',
  authenticate,
  requireActiveUser,
  rentalRequestWriteRateLimiter,
  validateParams(rentalRequestIdParamSchema),
  requireHandle,
  requireRequestLandlordActive,
  controller.markRentalRequestNoShow,
);

router.post(
  '/rental-requests/:requestId/accept-occupant',
  authenticate,
  requireActiveUser,
  rentalRequestWriteRateLimiter,
  validateParams(rentalRequestIdParamSchema),
  requireHandle,
  requireRequestLandlordActive,
  controller.acceptRentalRequestOccupant,
);

export default router;
