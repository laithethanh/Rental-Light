import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/property.controller';
import { authenticate } from '../middleware/auth.middleware';
import { adminWriteRateLimiter } from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { requireLandlordActive } from '../middleware/requireLandlordActive';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware';
import { getResourceScope } from '../services/resourceScope.service';
import type { ResourceScope } from '../types/rbac';
import {
  assignRoomServiceSchema,
  attachImageSchema,
  createHouseSchema,
  createRoomAssetSchema,
  createRoomSchema,
  createServicePriceSchema,
  createServiceSchema,
  houseIdParamSchema,
  houseImageParamSchema,
  houseVisibilitySchema,
  listHousesQuerySchema,
  listAmenitiesQuerySchema,
  listRoomsQuerySchema,
  listServicesQuerySchema,
  replaceRoomAmenitiesSchema,
  replaceRoomServicesSchema,
  roomAssetParamSchema,
  roomIdParamSchema,
  roomImageParamSchema,
  roomServiceParamSchema,
  serviceIdParamSchema,
  updateHousePaymentSettingsSchema,
  updateHouseSchema,
  updateImageSchema,
  updateRoomAssetSchema,
  updateRoomSchema,
  updateRoomServiceSchema,
  updateRoomStatusSchema,
  updateServiceSchema,
} from '../validators/property.validator';
import { appError } from '../utils/AppError';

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

const roomScope = async (req: Request): Promise<ResourceScope> => {
  const roomId = Number(req.params.roomId);
  const scope = await getResourceScope(req, 'room', roomId);
  if (scope === null) throw appError('ROOM_NOT_FOUND');
  return { ...scope, subjectUserIds: [] };
};

const serviceScope = async (req: Request): Promise<ResourceScope> => {
  const serviceId = Number(req.params.serviceId);
  const scope = await getResourceScope(req, 'service', serviceId);
  if (scope === null) throw appError('SERVICE_NOT_FOUND');
  return { ...scope, subjectUserIds: [] };
};

// House-scoped grant (house_manager) matches by houseId; owner-only actions
// must therefore resolve a scope with houseId = null so only the landlord's
// self grant (or a platform admin) can pass.
const houseStrictOwnerScope = async (req: Request): Promise<ResourceScope> => {
  const houseId = Number(req.params.houseId);
  const scope = await getResourceScope(req, 'house', houseId);
  if (scope === null) throw appError('HOUSE_NOT_FOUND');
  return { houseId: null, ownerUserIds: scope.ownerUserIds, subjectUserIds: [] };
};

const requireHouseView = requirePermission(PERMISSION_CODES.HOUSE_VIEW, { resolveScope: houseScope });
const requireHouseCreate = requirePermission(PERMISSION_CODES.HOUSE_CREATE, { resolveScope: selfScope });
const requireHouseUpdate = requirePermission(PERMISSION_CODES.HOUSE_UPDATE, { resolveScope: houseScope });
const requireHouseOwnerUpdate = requirePermission(PERMISSION_CODES.HOUSE_UPDATE, { resolveScope: houseStrictOwnerScope });
const requireRoomView = requirePermission(PERMISSION_CODES.ROOM_VIEW, { resolveScope: roomScope });
const requireRoomManage = requirePermission(PERMISSION_CODES.ROOM_MANAGE, { resolveScope: roomScope });
const requireRoomViewInHouse = requirePermission(PERMISSION_CODES.ROOM_VIEW, { resolveScope: houseScope });
const requireRoomManageInHouse = requirePermission(PERMISSION_CODES.ROOM_MANAGE, { resolveScope: houseScope });
const requireServiceView = requirePermission(PERMISSION_CODES.SERVICE_VIEW, { resolveScope: serviceScope });
const requireServiceManage = requirePermission(PERMISSION_CODES.SERVICE_MANAGE, { resolveScope: serviceScope });
const requireServiceViewInHouse = requirePermission(PERMISSION_CODES.SERVICE_VIEW, { resolveScope: houseScope });
const requireServiceManageInHouse = requirePermission(PERMISSION_CODES.SERVICE_MANAGE, { resolveScope: houseScope });

const requireSelfLandlordActive = requireLandlordActive(selfScope);
const requireHouseLandlordActive = requireLandlordActive(houseScope);
const requireRoomLandlordActive = requireLandlordActive(roomScope);
const requireServiceLandlordActive = requireLandlordActive(serviceScope);
const requireHouseOwnerLandlordActive = requireLandlordActive(houseStrictOwnerScope);

router.get('/landlord/houses', authenticate, requirePermission(PERMISSION_CODES.HOUSE_VIEW, { resolveScope: selfScope, allowAnyScope: true }), validateQuery(listHousesQuerySchema), controller.listHouses);
router.post('/landlord/houses', authenticate, adminWriteRateLimiter, requireHouseCreate, requireSelfLandlordActive, validateBody(createHouseSchema), controller.createHouse);
router.get('/landlord/houses/:houseId', authenticate, validateParams(houseIdParamSchema), requireHouseView, controller.getHouse);
router.patch('/landlord/houses/:houseId', authenticate, adminWriteRateLimiter, validateParams(houseIdParamSchema), requireHouseUpdate, requireHouseLandlordActive, validateBody(updateHouseSchema), controller.updateHouse);
router.patch('/landlord/houses/:houseId/payment-settings', authenticate, adminWriteRateLimiter, validateParams(houseIdParamSchema), requireHouseOwnerUpdate, requireHouseOwnerLandlordActive, validateBody(updateHousePaymentSettingsSchema), controller.updateHousePaymentSettings);
router.delete('/landlord/houses/:houseId', authenticate, adminWriteRateLimiter, validateParams(houseIdParamSchema), requireHouseOwnerUpdate, requireHouseOwnerLandlordActive, controller.deleteHouse);
router.post('/landlord/houses/:houseId/submit-review', authenticate, adminWriteRateLimiter, validateParams(houseIdParamSchema), requireHouseOwnerUpdate, requireHouseOwnerLandlordActive, controller.submitHouseForReview);
router.patch('/landlord/houses/:houseId/visibility', authenticate, adminWriteRateLimiter, validateParams(houseIdParamSchema), requireHouseOwnerUpdate, requireHouseOwnerLandlordActive, validateBody(houseVisibilitySchema), controller.setHouseVisibility);
router.post('/landlord/houses/:houseId/submit', authenticate, adminWriteRateLimiter, validateParams(houseIdParamSchema), requireHouseOwnerUpdate, requireHouseOwnerLandlordActive, controller.submitHouseForReview);
router.post('/landlord/houses/:houseId/hide', authenticate, adminWriteRateLimiter, validateParams(houseIdParamSchema), requireHouseOwnerUpdate, requireHouseOwnerLandlordActive, controller.hideHouse);
router.post('/landlord/houses/:houseId/unhide', authenticate, adminWriteRateLimiter, validateParams(houseIdParamSchema), requireHouseOwnerUpdate, requireHouseOwnerLandlordActive, controller.unhideHouse);

router.post('/landlord/houses/:houseId/images', authenticate, adminWriteRateLimiter, validateParams(houseIdParamSchema), requireHouseUpdate, requireHouseLandlordActive, validateBody(attachImageSchema), controller.addHouseImage);
router.put('/landlord/houses/:houseId/images/:imageId/primary', authenticate, adminWriteRateLimiter, validateParams(houseImageParamSchema), requireHouseUpdate, requireHouseLandlordActive, controller.setHousePrimaryImage);
router.patch('/landlord/houses/:houseId/images/:imageId', authenticate, adminWriteRateLimiter, validateParams(houseImageParamSchema), requireHouseUpdate, requireHouseLandlordActive, validateBody(updateImageSchema), controller.updateHouseImage);
router.delete('/landlord/houses/:houseId/images/:imageId', authenticate, adminWriteRateLimiter, validateParams(houseImageParamSchema), requireHouseUpdate, requireHouseLandlordActive, controller.deleteHouseImage);

router.get('/landlord/houses/:houseId/rooms', authenticate, validateParams(houseIdParamSchema), requireRoomViewInHouse, validateQuery(listRoomsQuerySchema), controller.listRooms);
router.post('/landlord/houses/:houseId/rooms', authenticate, adminWriteRateLimiter, validateParams(houseIdParamSchema), requireRoomManageInHouse, requireHouseLandlordActive, validateBody(createRoomSchema), controller.createRoom);
router.get('/landlord/houses/:houseId/amenities', authenticate, validateParams(houseIdParamSchema), requireRoomViewInHouse, validateQuery(listAmenitiesQuerySchema), controller.listHouseAmenities);
router.get('/landlord/rooms/:roomId', authenticate, validateParams(roomIdParamSchema), requireRoomView, controller.getRoom);
router.patch('/landlord/rooms/:roomId', authenticate, adminWriteRateLimiter, validateParams(roomIdParamSchema), requireRoomManage, requireRoomLandlordActive, validateBody(updateRoomSchema), controller.updateRoom);
router.patch('/landlord/rooms/:roomId/status', authenticate, adminWriteRateLimiter, validateParams(roomIdParamSchema), requireRoomManage, requireRoomLandlordActive, validateBody(updateRoomStatusSchema), controller.updateRoomStatus);
router.delete('/landlord/rooms/:roomId', authenticate, adminWriteRateLimiter, validateParams(roomIdParamSchema), requireRoomManage, requireRoomLandlordActive, controller.deleteRoom);

router.post('/landlord/rooms/:roomId/images', authenticate, adminWriteRateLimiter, validateParams(roomIdParamSchema), requireRoomManage, requireRoomLandlordActive, validateBody(attachImageSchema), controller.addRoomImage);
router.put('/landlord/rooms/:roomId/images/:imageId/primary', authenticate, adminWriteRateLimiter, validateParams(roomImageParamSchema), requireRoomManage, requireRoomLandlordActive, controller.setRoomPrimaryImage);
router.patch('/landlord/rooms/:roomId/images/:imageId', authenticate, adminWriteRateLimiter, validateParams(roomImageParamSchema), requireRoomManage, requireRoomLandlordActive, validateBody(updateImageSchema), controller.updateRoomImage);
router.delete('/landlord/rooms/:roomId/images/:imageId', authenticate, adminWriteRateLimiter, validateParams(roomImageParamSchema), requireRoomManage, requireRoomLandlordActive, controller.deleteRoomImage);

router.put('/landlord/rooms/:roomId/amenities', authenticate, adminWriteRateLimiter, validateParams(roomIdParamSchema), requireRoomManage, requireRoomLandlordActive, validateBody(replaceRoomAmenitiesSchema), controller.replaceRoomAmenities);
router.get('/landlord/rooms/:roomId/assets', authenticate, validateParams(roomIdParamSchema), requireRoomView, controller.listRoomAssets);
router.post('/landlord/rooms/:roomId/assets', authenticate, adminWriteRateLimiter, validateParams(roomIdParamSchema), requireRoomManage, requireRoomLandlordActive, validateBody(createRoomAssetSchema), controller.createRoomAsset);
router.patch('/landlord/rooms/:roomId/assets/:assetId', authenticate, adminWriteRateLimiter, validateParams(roomAssetParamSchema), requireRoomManage, requireRoomLandlordActive, validateBody(updateRoomAssetSchema), controller.updateRoomAsset);
router.delete('/landlord/rooms/:roomId/assets/:assetId', authenticate, adminWriteRateLimiter, validateParams(roomAssetParamSchema), requireRoomManage, requireRoomLandlordActive, controller.deleteRoomAsset);

router.get('/landlord/rooms/:roomId/services', authenticate, validateParams(roomIdParamSchema), requireRoomView, controller.listRoomServices);
router.post('/landlord/rooms/:roomId/services', authenticate, adminWriteRateLimiter, validateParams(roomIdParamSchema), requireRoomManage, requireRoomLandlordActive, validateBody(assignRoomServiceSchema), controller.assignRoomService);
router.put('/landlord/rooms/:roomId/services', authenticate, adminWriteRateLimiter, validateParams(roomIdParamSchema), requireRoomManage, requireRoomLandlordActive, validateBody(replaceRoomServicesSchema), controller.replaceRoomServices);
router.patch('/landlord/rooms/:roomId/services/:serviceId', authenticate, adminWriteRateLimiter, validateParams(roomServiceParamSchema), requireRoomManage, requireRoomLandlordActive, validateBody(updateRoomServiceSchema), controller.updateAssignedRoomService);
router.delete('/landlord/rooms/:roomId/services/:serviceId', authenticate, adminWriteRateLimiter, validateParams(roomServiceParamSchema), requireRoomManage, requireRoomLandlordActive, controller.removeAssignedRoomService);

router.get('/landlord/houses/:houseId/services', authenticate, validateParams(houseIdParamSchema), requireServiceViewInHouse, validateQuery(listServicesQuerySchema), controller.listServices);
router.post('/landlord/houses/:houseId/services', authenticate, adminWriteRateLimiter, validateParams(houseIdParamSchema), requireServiceManageInHouse, requireHouseLandlordActive, validateBody(createServiceSchema), controller.createService);
router.get('/landlord/services/:serviceId', authenticate, validateParams(serviceIdParamSchema), requireServiceView, controller.getService);
router.patch('/landlord/services/:serviceId', authenticate, adminWriteRateLimiter, validateParams(serviceIdParamSchema), requireServiceManage, requireServiceLandlordActive, validateBody(updateServiceSchema), controller.updateService);
router.delete('/landlord/services/:serviceId', authenticate, adminWriteRateLimiter, validateParams(serviceIdParamSchema), requireServiceManage, requireServiceLandlordActive, controller.deleteService);
router.get('/landlord/services/:serviceId/price-history', authenticate, validateParams(serviceIdParamSchema), requireServiceView, controller.listServicePriceHistory);
router.post('/landlord/services/:serviceId/price-history', authenticate, adminWriteRateLimiter, validateParams(serviceIdParamSchema), requireServiceManage, requireServiceLandlordActive, validateBody(createServicePriceSchema), controller.addServicePrice);

export default router;
