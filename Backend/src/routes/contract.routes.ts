import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/contract.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  contractReadRateLimiter,
  contractWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { requireLandlordActive } from '../middleware/requireLandlordActive';
import { requireHouseSubscriptionWritable } from '../middleware/requireHouseSubscriptionActive';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middleware/validate.middleware';
import { Contract, ContractOccupant, HandoverRecord, Room } from '../models';
import { getResourceScope } from '../services/resourceScope.service';
import type { ResourceScope } from '../types/rbac';
import { appError } from '../utils/AppError';
import {
  activateContractSchema,
  addOccupantSchema,
  cancelContractSchema,
  contractIdParamSchema,
  createContractSchema,
  createHandoverSchema,
  createRentChangeSchema,
  extendContractSchema,
  finishContractSchema,
  handoverIdParamSchema,
  houseContractParamSchema,
  liquidateContractSchema,
  listContractsQuerySchema,
  moveOutOccupantSchema,
  occupantParamSchema,
  sendForSignatureSchema,
  terminateContractSchema,
  updateContractSchema,
  updateOccupantResidenceSchema,
  updateOccupantSchema,
  uploadSignedContractSchema,
} from '../validators/contract.validator';

const router = Router();

const buildContractScope = async (
  contractId: number,
): Promise<ResourceScope | null> => {
  const contract = (await Contract.findByPk(contractId, {
    attributes: ['id', 'roomId', 'landlordId', 'tenantId'],
  })) as unknown as {
    id: number;
    roomId: number;
    landlordId: number;
    tenantId: number;
  } | null;

  if (contract === null) {
    return null;
  }

  const room = (await Room.findByPk(contract.roomId, {
    attributes: ['id', 'houseId'],
  })) as unknown as { id: number; houseId: number } | null;

  if (room === null) {
    return null;
  }

  const occupants = (await ContractOccupant.findAll({
    where: { contractId, moveOutDate: null },
    attributes: ['userId'],
  })) as unknown as { userId: number | null }[];

  const subjectUserIds = [contract.tenantId];

  for (const occupant of occupants) {
    if (
      occupant.userId !== null &&
      !subjectUserIds.includes(occupant.userId)
    ) {
      subjectUserIds.push(occupant.userId);
    }
  }

  return {
    houseId: room.houseId,
    ownerUserIds: [contract.landlordId],
    subjectUserIds,
  };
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
  const contractId = Number(req.params.contractId);
  const scope = await buildContractScope(contractId);

  if (scope === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return scope;
};

const handoverScope = async (req: Request): Promise<ResourceScope> => {
  const handoverId = Number(req.params.handoverId);
  const handover = (await HandoverRecord.findByPk(handoverId, {
    attributes: ['id', 'contractId'],
  })) as unknown as { id: number; contractId: number } | null;

  if (handover === null) {
    throw appError('HANDOVER_NOT_FOUND');
  }

  const scope = await buildContractScope(handover.contractId);

  if (scope === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return scope;
};

const requireList = requirePermission(PERMISSION_CODES.CONTRACT_VIEW, {
  allowAnyScope: true,
});
const requireView = requirePermission(PERMISSION_CODES.CONTRACT_VIEW, {
  resolveScope: contractScope,
});
const requireManage = requirePermission(PERMISSION_CODES.CONTRACT_MANAGE, {
  resolveScope: contractScope,
});
const requireCreate = requirePermission(PERMISSION_CODES.CONTRACT_MANAGE, {
  resolveScope: houseScope,
});
const requireSign = requirePermission(PERMISSION_CODES.CONTRACT_VIEW, {
  resolveScope: handoverScope,
});

const requireHouseSubscription = requireHouseSubscriptionWritable(houseScope);
const requireHouseLandlordActive = requireLandlordActive(houseScope);
const requireContractLandlordActive = requireLandlordActive(contractScope);

router.post(
  '/houses/:houseId/contracts',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(houseContractParamSchema),
  requireCreate,
  requireHouseLandlordActive,
  requireHouseSubscription,
  validateBody(createContractSchema),
  controller.createContract,
);

router.get(
  '/contracts',
  authenticate,
  requireActiveUser,
  contractReadRateLimiter,
  requireList,
  validateQuery(listContractsQuerySchema),
  controller.listContracts,
);

router.get(
  '/contracts/:contractId',
  authenticate,
  requireActiveUser,
  contractReadRateLimiter,
  validateParams(contractIdParamSchema),
  requireView,
  controller.getContract,
);

router.patch(
  '/contracts/:contractId',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(updateContractSchema),
  controller.updateContract,
);

router.post(
  '/contracts/:contractId/send-for-signature',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(sendForSignatureSchema),
  controller.sendForSignature,
);

router.post(
  '/contracts/:contractId/upload-signed',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(uploadSignedContractSchema),
  controller.uploadSigned,
);

router.post(
  '/contracts/:contractId/activate',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(activateContractSchema),
  controller.activateContract,
);

router.post(
  '/contracts/:contractId/cancel',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(cancelContractSchema),
  controller.cancelContract,
);

router.post(
  '/contracts/:contractId/finish',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(finishContractSchema),
  controller.finishContract,
);

router.post(
  '/contracts/:contractId/terminate',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(terminateContractSchema),
  controller.terminateContract,
);

router.post(
  '/contracts/:contractId/liquidate',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(liquidateContractSchema),
  controller.liquidateContract,
);

router.post(
  '/contracts/:contractId/extend',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(extendContractSchema),
  controller.extendContract,
);

router.get(
  '/contracts/:contractId/occupants',
  authenticate,
  requireActiveUser,
  contractReadRateLimiter,
  validateParams(contractIdParamSchema),
  requireView,
  controller.listOccupants,
);

router.post(
  '/contracts/:contractId/occupants',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(addOccupantSchema),
  controller.addOccupant,
);

router.patch(
  '/contracts/:contractId/occupants/:occupantId',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(occupantParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(updateOccupantSchema),
  controller.updateOccupant,
);

router.post(
  '/contracts/:contractId/occupants/:occupantId/move-out',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(occupantParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(moveOutOccupantSchema),
  controller.moveOutOccupant,
);

router.patch(
  '/contracts/:contractId/occupants/:occupantId/residence',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(occupantParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(updateOccupantResidenceSchema),
  controller.updateOccupantResidence,
);

router.get(
  '/contracts/:contractId/rent-changes',
  authenticate,
  requireActiveUser,
  contractReadRateLimiter,
  validateParams(contractIdParamSchema),
  requireView,
  controller.listRentChanges,
);

router.post(
  '/contracts/:contractId/rent-changes',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(createRentChangeSchema),
  controller.createRentChange,
);

router.get(
  '/contracts/:contractId/handovers',
  authenticate,
  requireActiveUser,
  contractReadRateLimiter,
  validateParams(contractIdParamSchema),
  requireView,
  controller.listHandovers,
);

router.post(
  '/contracts/:contractId/handovers',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(contractIdParamSchema),
  requireManage,
  requireContractLandlordActive,
  validateBody(createHandoverSchema),
  controller.createHandover,
);

router.post(
  '/handovers/:handoverId/sign',
  authenticate,
  requireActiveUser,
  contractWriteRateLimiter,
  validateParams(handoverIdParamSchema),
  requireSign,
  controller.signHandover,
);

export default router;
