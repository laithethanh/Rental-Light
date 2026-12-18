import type { Request } from 'express';
import {
  Bill,
  Contract,
  ContractOccupant,
  ContractSettlement,
  Conversation,
  Deposit,
  DepositRefundTransfer,
  ElectricWaterUsage,
  HandoverRecord,
  House,
  MaintenanceRequest,
  MoveOutRequest,
  Payment,
  PaymentAllocation,
  RentalRequest,
  Review,
  Room,
  Service,
} from '../models';
import type { ResourceScope } from '../types/rbac';
import { getVietnamTimeParts } from '../utils/dateTime';

export const RESOURCE_TYPES = [
  'house',
  'room',
  'service',
  'conversation',
  'review',
  'contract',
  'deposit',
  'rental_request',
  'maintenance_request',
  'electric_water_usage',
  'bill',
  'payment',
  'refund_transfer',
  'contract_settlement',
  'handover_record',
  'move_out_request',
] as const;

export type ResourceType = (typeof RESOURCE_TYPES)[number];

const scopeFromHouse = async (houseId: number): Promise<ResourceScope | null> => {
  const house = (await House.findByPk(houseId, {
    attributes: ['id', 'landlordId'],
  })) as { id: number; landlordId: number } | null;

  if (house === null) {
    return null;
  }

  return {
    houseId: house.id,
    ownerUserIds: [house.landlordId],
    subjectUserIds: [],
  };
};

const scopeFromRoom = async (roomId: number): Promise<ResourceScope | null> => {
  const room = (await Room.findByPk(roomId, {
    attributes: ['id', 'houseId'],
  })) as { id: number; houseId: number } | null;

  if (room === null) {
    return null;
  }

  return scopeFromHouse(room.houseId);
};

const dateOnly = (value: Date): string => {
  const { year, month, day } = getVietnamTimeParts(value);
  return `${year}-${`${month}`.padStart(2, '0')}-${`${day}`.padStart(2, '0')}`;
};

const occupantUserIds = async (
  contractId: number,
  rangeStart: string,
  rangeEnd: string,
): Promise<number[]> => {
  const occupants = (await ContractOccupant.findAll({
    where: { contractId },
    attributes: ['userId', 'moveInDate', 'moveOutDate'],
  })) as unknown as Array<{
    userId: number;
    moveInDate: string | null;
    moveOutDate: string | null;
  }>;

  return occupants
    .filter(
      (occupant) =>
        (occupant.moveInDate === null || occupant.moveInDate <= rangeEnd) &&
        (occupant.moveOutDate === null || occupant.moveOutDate >= rangeStart),
    )
    .map((occupant) => occupant.userId);
};

const scopeFromContract = async (contractId: number): Promise<ResourceScope | null> => {
  const contract = (await Contract.findByPk(contractId, {
    attributes: ['id', 'roomId', 'landlordId', 'tenantId'],
  })) as {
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
  })) as { id: number; houseId: number } | null;

  if (room === null) {
    return null;
  }

  const today = dateOnly(new Date());
  const occupants = await occupantUserIds(contract.id, today, today);

  return {
    houseId: room.houseId,
    ownerUserIds: [contract.landlordId],
    subjectUserIds: [...new Set([contract.tenantId, ...occupants])],
  };
};

const scopeFromBill = async (billId: number): Promise<ResourceScope | null> => {
  const bill = (await Bill.findByPk(billId, {
    attributes: ['id', 'contractId', 'landlordId', 'periodStart', 'periodEnd'],
  })) as {
    id: number;
    contractId: number;
    landlordId: number;
    periodStart: string;
    periodEnd: string;
  } | null;

  if (bill === null) {
    return null;
  }

  const contractScope = await scopeFromContract(bill.contractId);

  if (contractScope === null) {
    return null;
  }

  const occupants = await occupantUserIds(
    bill.contractId,
    bill.periodStart,
    bill.periodEnd,
  );

  return {
    ...contractScope,
    ownerUserIds: [bill.landlordId, ...contractScope.ownerUserIds],
    subjectUserIds: [...new Set([...contractScope.subjectUserIds, ...occupants])],
  };
};

const resolveScope = async (type: ResourceType, id: number): Promise<ResourceScope | null> => {
  switch (type) {
    case 'house':
      return scopeFromHouse(id);

    case 'room': {
      return scopeFromRoom(id);
    }

    case 'service': {
      const service = (await Service.findByPk(id, {
        attributes: ['id', 'houseId'],
      })) as { id: number; houseId: number } | null;
      return service === null ? null : scopeFromHouse(service.houseId);
    }

    case 'conversation': {
      const conversation = (await Conversation.findByPk(id, {
        attributes: ['id', 'houseId', 'tenantId', 'landlordId'],
      })) as {
        id: number;
        houseId: number;
        tenantId: number;
        landlordId: number;
      } | null;

      if (conversation === null) {
        return null;
      }

      return {
        houseId: conversation.houseId,
        ownerUserIds: [conversation.landlordId],
        subjectUserIds: [conversation.tenantId],
      };
    }

    case 'review': {
      const review = (await Review.findByPk(id, {
        attributes: ['id', 'houseId', 'userId'],
      })) as { id: number; houseId: number; userId: number } | null;

      if (review === null) {
        return null;
      }

      const houseScope = await scopeFromHouse(review.houseId);

      if (houseScope === null) {
        return null;
      }

      return { ...houseScope, subjectUserIds: [review.userId] };
    }

    case 'contract':
      return scopeFromContract(id);

    case 'deposit': {
      const deposit = (await Deposit.findByPk(id, {
        attributes: ['id', 'roomId', 'userId'],
      })) as { id: number; roomId: number; userId: number } | null;

      if (deposit === null) {
        return null;
      }

      const roomScope = await scopeFromRoom(deposit.roomId);

      if (roomScope === null) {
        return null;
      }

      return { ...roomScope, subjectUserIds: [deposit.userId] };
    }

    case 'rental_request': {
      const rentalRequest = (await RentalRequest.findByPk(id, {
        attributes: ['id', 'roomId', 'userId'],
      })) as { id: number; roomId: number; userId: number } | null;

      if (rentalRequest === null) {
        return null;
      }

      const roomScope = await scopeFromRoom(rentalRequest.roomId);

      if (roomScope === null) {
        return null;
      }

      return { ...roomScope, subjectUserIds: [rentalRequest.userId] };
    }

    case 'maintenance_request': {
      const maintenanceRequest = (await MaintenanceRequest.findByPk(id, {
        attributes: ['id', 'roomId', 'contractId', 'tenantId'],
      })) as {
        id: number;
        roomId: number;
        contractId: number | null;
        tenantId: number;
      } | null;

      if (maintenanceRequest === null) {
        return null;
      }

      if (maintenanceRequest.contractId !== null) {
        const contractScope = await scopeFromContract(maintenanceRequest.contractId);

        if (contractScope !== null) {
          return {
            ...contractScope,
            subjectUserIds: [
              ...new Set([maintenanceRequest.tenantId, ...contractScope.subjectUserIds]),
            ],
          };
        }
      }

      const roomScope = await scopeFromRoom(maintenanceRequest.roomId);

      if (roomScope === null) {
        return null;
      }

      return { ...roomScope, subjectUserIds: [maintenanceRequest.tenantId] };
    }

    case 'electric_water_usage': {
      const usage = (await ElectricWaterUsage.findByPk(id, {
        attributes: ['id', 'roomId', 'billId'],
      })) as { id: number; roomId: number; billId: number | null } | null;

      if (usage === null) {
        return null;
      }

      return usage.billId === null ? scopeFromRoom(usage.roomId) : scopeFromBill(usage.billId);
    }

    case 'bill':
      return scopeFromBill(id);

    case 'payment': {
      const payment = (await Payment.findByPk(id, {
        attributes: ['id', 'billId', 'depositId', 'payerId', 'landlordId'],
      })) as {
        id: number;
        billId: number | null;
        depositId: number | null;
        payerId: number;
        landlordId: number;
      } | null;

      if (payment === null) {
        return null;
      }

      let targetScope: ResourceScope | null = null;

      if (payment.depositId !== null) {
        const deposit = (await Deposit.findByPk(payment.depositId, {
          attributes: ['id', 'roomId'],
        })) as { id: number; roomId: number } | null;
        targetScope = deposit === null ? null : await scopeFromRoom(deposit.roomId);
      } else if (payment.billId !== null) {
        targetScope = await scopeFromBill(payment.billId);
      } else {
        const allocations = (await PaymentAllocation.findAll({
          where: { paymentId: payment.id },
          attributes: ['id', 'billId'],
          order: [['id', 'ASC']],
        })) as unknown as { id: number; billId: number }[];

        if (allocations.length > 0) {
          const allocationScopes = await Promise.all(
            allocations.map((allocation) => scopeFromBill(allocation.billId)),
          );
          const firstScope = allocationScopes[0];

          // A payment has one house scope. Never let its first allocation hide
          // allocations that belong to a different house or landlord.
          if (
            firstScope === undefined ||
            firstScope === null ||
            firstScope.houseId === null ||
            allocationScopes.some(
              (scope) =>
                scope === null ||
                scope.houseId !== firstScope.houseId ||
                !scope.ownerUserIds.includes(payment.landlordId),
            )
          ) {
            return null;
          }

          targetScope = firstScope;
        }
      }

      return {
        houseId: targetScope?.houseId ?? null,
        ownerUserIds: [payment.landlordId],
        subjectUserIds: [
          ...new Set([payment.payerId, ...(targetScope?.subjectUserIds ?? [])]),
        ],
      };
    }

    case 'refund_transfer': {
      const transfer = (await DepositRefundTransfer.findByPk(id, {
        attributes: ['id', 'depositId'],
      })) as { id: number; depositId: number } | null;

      return transfer === null ? null : resolveScope('deposit', transfer.depositId);
    }

    case 'contract_settlement': {
      const settlement = (await ContractSettlement.findByPk(id, {
        attributes: ['id', 'contractId'],
      })) as { id: number; contractId: number } | null;
      return settlement === null ? null : scopeFromContract(settlement.contractId);
    }

    case 'handover_record': {
      const handover = (await HandoverRecord.findByPk(id, {
        attributes: ['id', 'contractId'],
      })) as { id: number; contractId: number } | null;
      return handover === null ? null : scopeFromContract(handover.contractId);
    }

    case 'move_out_request': {
      const moveOutRequest = (await MoveOutRequest.findByPk(id, {
        attributes: ['id', 'contractId'],
      })) as { id: number; contractId: number } | null;

      return moveOutRequest === null ? null : scopeFromContract(moveOutRequest.contractId);
    }

    default:
      return null;
  }
};

const requestCache = new WeakMap<Request, Map<string, Promise<ResourceScope | null>>>();

const cacheForRequest = (
  req: Request,
): Map<string, Promise<ResourceScope | null>> => {
  const existing = requestCache.get(req);

  if (existing !== undefined) {
    return existing;
  }

  const created = new Map<string, Promise<ResourceScope | null>>();
  requestCache.set(req, created);
  return created;
};

/**
 * Suy ra phạm vi nhà/chủ sở hữu/chủ thể từ tài nguyên.
 * Cache theo request để nhiều middleware trong cùng request không query lặp.
 */
export const getResourceScope = (
  req: Request,
  type: ResourceType,
  id: number,
): Promise<ResourceScope | null> => {
  const cache = cacheForRequest(req);
  const key = `${type}:${id}`;
  const existing = cache.get(key);

  if (existing !== undefined) {
    return existing;
  }

  const value = resolveScope(type, id);
  cache.set(key, value);
  return value;
};

export const getHouseIdOf = async (
  req: Request,
  type: ResourceType,
  id: number,
): Promise<number | null> => {
  const scope = await getResourceScope(req, type, id);
  return scope?.houseId ?? null;
};
