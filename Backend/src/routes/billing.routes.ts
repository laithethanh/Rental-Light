import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/billing.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  billReadRateLimiter,
  billWriteRateLimiter,
  meterReadRateLimiter,
  meterWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { requireLandlordActive } from '../middleware/requireLandlordActive';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middleware/validate.middleware';
import { Room } from '../models';
import { getResourceScope } from '../services/resourceScope.service';
import type { ResourceScope } from '../types/rbac';
import { appError } from '../utils/AppError';
import {
  billParamSchema,
  bulkReadingsSchema,
  cancelBillSchema,
  contractParamSchema,
  createAdhocBillSchema,
  generateBillsSchema,
  houseParamSchema,
  issueBillsSchema,
  listBillsQuerySchema,
  listReadingsQuerySchema,
  myBillsQuerySchema,
  roomParamSchema,
  updateBillSchema,
  upsertRoomReadingsSchema,
} from '../validators/billing.validator';

const router = Router();

const houseScope = async (req: Request): Promise<ResourceScope> => {
  const houseId = Number(req.params.houseId);
  const scope = await getResourceScope(req, 'house', houseId);

  if (scope === null) {
    throw appError('HOUSE_NOT_FOUND');
  }

  return { ...scope, subjectUserIds: [] };
};

const roomScope = async (req: Request): Promise<ResourceScope> => {
  const roomId = Number(req.params.roomId);
  const room = (await Room.findByPk(roomId, {
    attributes: ['id', 'houseId'],
  })) as unknown as { id: number; houseId: number } | null;

  if (room === null) {
    throw appError('ROOM_NOT_FOUND');
  }

  const scope = await getResourceScope(req, 'house', room.houseId);

  if (scope === null) {
    throw appError('HOUSE_NOT_FOUND');
  }

  return { ...scope, subjectUserIds: [] };
};

const billScope = async (req: Request): Promise<ResourceScope> => {
  const scope = await getResourceScope(req, 'bill', Number(req.params.billId));

  if (scope === null) {
    throw appError('BILL_NOT_FOUND');
  }

  return scope;
};

const contractScope = async (req: Request): Promise<ResourceScope> => {
  const scope = await getResourceScope(req, 'contract', Number(req.params.contractId));

  if (scope === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return scope;
};

const requireMeterRecordHouse = requirePermission(PERMISSION_CODES.METER_RECORD, {
  resolveScope: houseScope,
});
const requireMeterRecordRoom = requirePermission(PERMISSION_CODES.METER_RECORD, {
  resolveScope: roomScope,
});
const requireBillManageHouse = requirePermission(PERMISSION_CODES.BILL_MANAGE, {
  resolveScope: houseScope,
});
const requireBillManageBill = requirePermission(PERMISSION_CODES.BILL_MANAGE, {
  resolveScope: billScope,
});
const requireBillManageContract = requirePermission(PERMISSION_CODES.BILL_MANAGE, {
  resolveScope: contractScope,
});
const requireBillViewHouse = requirePermission(PERMISSION_CODES.BILL_VIEW, {
  resolveScope: houseScope,
});
const requireBillViewBill = requirePermission(PERMISSION_CODES.BILL_VIEW, {
  resolveScope: billScope,
});
const requireBillList = requirePermission(PERMISSION_CODES.BILL_VIEW, {
  allowAnyScope: true,
});
const requireHouseLandlordActive = requireLandlordActive(houseScope);
const requireRoomLandlordActive = requireLandlordActive(roomScope);
const requireBillLandlordActive = requireLandlordActive(billScope);
const requireContractLandlordActive = requireLandlordActive(contractScope);

router.get(
  '/houses/:houseId/meter-readings',
  authenticate,
  requireActiveUser,
  meterReadRateLimiter,
  validateParams(houseParamSchema),
  requireMeterRecordHouse,
  validateQuery(listReadingsQuerySchema),
  controller.listHouseReadings,
);

router.put(
  '/rooms/:roomId/meter-readings',
  authenticate,
  requireActiveUser,
  meterWriteRateLimiter,
  validateParams(roomParamSchema),
  requireMeterRecordRoom,
  requireRoomLandlordActive,
  validateBody(upsertRoomReadingsSchema),
  controller.upsertRoomReadings,
);

router.post(
  '/houses/:houseId/meter-readings/bulk',
  authenticate,
  requireActiveUser,
  meterWriteRateLimiter,
  validateParams(houseParamSchema),
  requireMeterRecordHouse,
  requireHouseLandlordActive,
  validateBody(bulkReadingsSchema),
  controller.upsertBulkReadings,
);

router.post(
  '/houses/:houseId/bills/generate',
  authenticate,
  requireActiveUser,
  billWriteRateLimiter,
  validateParams(houseParamSchema),
  requireBillManageHouse,
  requireHouseLandlordActive,
  validateBody(generateBillsSchema),
  controller.generateBills,
);

router.get(
  '/houses/:houseId/bills',
  authenticate,
  requireActiveUser,
  billReadRateLimiter,
  validateParams(houseParamSchema),
  requireBillViewHouse,
  validateQuery(listBillsQuerySchema),
  controller.listHouseBills,
);

router.get(
  '/me/bills',
  authenticate,
  requireActiveUser,
  billReadRateLimiter,
  requireBillList,
  validateQuery(myBillsQuerySchema),
  controller.listMyBills,
);

router.get(
  '/bills/:billId',
  authenticate,
  requireActiveUser,
  billReadRateLimiter,
  validateParams(billParamSchema),
  requireBillViewBill,
  controller.getBill,
);

router.patch(
  '/bills/:billId',
  authenticate,
  requireActiveUser,
  billWriteRateLimiter,
  validateParams(billParamSchema),
  requireBillManageBill,
  requireBillLandlordActive,
  validateBody(updateBillSchema),
  controller.updateBill,
);

router.post(
  '/bills/:billId/issue',
  authenticate,
  requireActiveUser,
  billWriteRateLimiter,
  validateParams(billParamSchema),
  requireBillManageBill,
  requireBillLandlordActive,
  controller.issueBill,
);

router.post(
  '/houses/:houseId/bills/issue',
  authenticate,
  requireActiveUser,
  billWriteRateLimiter,
  validateParams(houseParamSchema),
  requireBillManageHouse,
  requireHouseLandlordActive,
  validateBody(issueBillsSchema),
  controller.issueHouseBills,
);

router.post(
  '/bills/:billId/cancel',
  authenticate,
  requireActiveUser,
  billWriteRateLimiter,
  validateParams(billParamSchema),
  requireBillManageBill,
  requireBillLandlordActive,
  validateBody(cancelBillSchema),
  controller.cancelBill,
);

router.post(
  '/contracts/:contractId/bills',
  authenticate,
  requireActiveUser,
  billWriteRateLimiter,
  validateParams(contractParamSchema),
  requireBillManageContract,
  requireContractLandlordActive,
  validateBody(createAdhocBillSchema),
  controller.createAdhocBill,
);

export default router;
