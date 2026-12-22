import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import {
  Contract,
  ContractOccupant,
  MoveOutRequest,
  Room,
  type ContractAttributes,
  type ContractOccupantAttributes,
  type MoveOutRequestAttributes,
} from '../models';
import { appError } from '../utils/AppError';
import { getVietnamTimeParts } from '../utils/dateTime';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { notify, notifyHouseMembers } from './notification.service';
import { createSettlement } from './settlement.service';
import type { RequestContext } from './session.service';
import type {
  CreateMoveOutRequestInput,
  RejectMoveOutRequestInput,
} from '../validators/moveOut.validator';

const ACTIVE_REQUEST_STATUSES = ['pending', 'approved'] as const;

const todayDateOnly = (): string => {
  const { year, month, day } = getVietnamTimeParts(new Date());
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const addDaysDateOnly = (value: string, days: number): string => {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const mapMoveOutRequest = (row: MoveOutRequestAttributes) => ({
  id: row.id,
  contractId: row.contractId,
  requestedBy: row.requestedBy,
  expectedMoveOutDate: row.expectedMoveOutDate,
  reason: row.reason,
  status: row.status,
  rejectReason: row.rejectReason,
  handledBy: row.handledBy,
  handledAt: row.handledAt,
  createdAt: row.createdAt,
});

const lockMoveOutRequest = async (
  requestId: number,
  transaction: Transaction,
): Promise<MoveOutRequestAttributes> => {
  const request = (await MoveOutRequest.findByPk(requestId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as MoveOutRequestAttributes | null;

  if (request === null) {
    throw appError('MOVE_OUT_REQUEST_NOT_FOUND');
  }

  return request;
};

const loadContract = async (
  contractId: number,
  transaction: Transaction,
  lock = false,
): Promise<ContractAttributes> => {
  const contract = (await Contract.findByPk(contractId, {
    ...(lock ? { lock: transaction.LOCK.UPDATE } : {}),
    transaction,
  })) as unknown as ContractAttributes | null;

  if (contract === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return contract;
};

const resolveHouseId = async (
  roomId: number,
  transaction: Transaction,
): Promise<number> => {
  const room = (await Room.findByPk(roomId, {
    attributes: ['id', 'houseId'],
    transaction,
  })) as unknown as { id: number; houseId: number } | null;

  if (room === null) {
    throw appError('ROOM_NOT_FOUND');
  }

  return room.houseId;
};

const getRequest = async (requestId: number) => {
  const request = (await MoveOutRequest.findByPk(requestId)) as unknown as
    | MoveOutRequestAttributes
    | null;

  if (request === null) {
    throw appError('MOVE_OUT_REQUEST_NOT_FOUND');
  }

  return mapMoveOutRequest(request);
};

export const createMoveOutRequest = async (
  actorId: number,
  contractId: number,
  input: CreateMoveOutRequestInput,
  context: RequestContext,
) => {
  let requestId: number;
  try {
    requestId = await withTransactionRetry(async (transaction) => {
    const contract = await loadContract(contractId, transaction, true);

    if (contract.status !== 'active') {
      throw appError('CONTRACT_INVALID_STATE');
    }

    const isTenant = contract.tenantId === actorId;

    if (!isTenant) {
      const occupant = (await ContractOccupant.findOne({
        where: {
          contractId,
          userId: actorId,
          isRepresentative: true,
          moveOutDate: null,
        },
        transaction,
      })) as unknown as ContractOccupantAttributes | null;

      if (occupant === null) {
        throw appError('FORBIDDEN');
      }
    }

    if (
      input.expectedMoveOutDate < contract.startDate ||
      input.expectedMoveOutDate < todayDateOnly()
    ) {
      throw appError('MOVE_OUT_DATE_INVALID');
    }

    const noticeDays = Math.max(0, Number(contract.noticeDays) || 0);
    const earliestMoveOutDate = addDaysDateOnly(todayDateOnly(), noticeDays);

    if (input.expectedMoveOutDate < earliestMoveOutDate) {
      throw appError('MOVE_OUT_DATE_INVALID', {
        message: `Ngày trả phòng phải cách hôm nay ít nhất ${noticeDays} ngày báo trước (từ ${earliestMoveOutDate}).`,
      });
    }

    const existing = await MoveOutRequest.count({
      where: {
        contractId,
        status: { [Op.in]: [...ACTIVE_REQUEST_STATUSES] },
      },
      transaction,
    });

    if (existing > 0) {
      throw appError('MOVE_OUT_REQUEST_EXISTS');
    }

    const request = (await MoveOutRequest.create(
      {
        contractId,
        requestedBy: actorId,
        expectedMoveOutDate: input.expectedMoveOutDate,
        reason: input.reason ?? null,
        status: 'pending',
      },
      { transaction },
    )) as unknown as MoveOutRequestAttributes;

    const houseId = await resolveHouseId(contract.roomId, transaction);

    await notifyHouseMembers(
      {
        houseId,
        type: 'contract',
        title: 'Có yêu cầu trả phòng',
        message: `Hợp đồng ${contract.contractCode} có yêu cầu trả phòng dự kiến ${input.expectedMoveOutDate}.`,
        relatedType: 'move_out_request',
        relatedId: request.id,
      },
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'move_out.request.create',
        entityType: 'move_out_request',
        entityId: request.id,
        description: `Tạo yêu cầu trả phòng cho hợp đồng ${contract.contractCode}.`,
        newData: {
          expectedMoveOutDate: input.expectedMoveOutDate,
          reason: input.reason ?? null,
        },
        context,
      },
      { transaction },
    );

    return request.id;
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      throw appError('MOVE_OUT_REQUEST_EXISTS');
    }
    throw error;
  }

  return getRequest(requestId);
};

export const listMoveOutRequests = async (contractId: number) => {
  const contract = (await Contract.findByPk(contractId, {
    attributes: ['id'],
  })) as unknown as { id: number } | null;

  if (contract === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  const rows = (await MoveOutRequest.findAll({
    where: { contractId },
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
  })) as unknown as MoveOutRequestAttributes[];

  return rows.map(mapMoveOutRequest);
};

export const cancelMoveOutRequest = async (
  actorId: number,
  requestId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const request = await lockMoveOutRequest(requestId, transaction);

    if (request.requestedBy !== actorId) {
      throw appError('FORBIDDEN');
    }

    if (request.status !== 'pending') {
      throw appError('MOVE_OUT_REQUEST_INVALID_STATE');
    }

    const [updated] = await MoveOutRequest.update(
      { status: 'canceled' },
      {
        where: { id: requestId, status: 'pending' },
        transaction,
      },
    );

    if (updated !== 1) {
      throw appError('MOVE_OUT_REQUEST_INVALID_STATE');
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'move_out.request.cancel',
        entityType: 'move_out_request',
        entityId: requestId,
        description: 'Hủy yêu cầu trả phòng.',
        oldData: { status: request.status },
        newData: { status: 'canceled' },
        context,
      },
      { transaction },
    );
  });

  return getRequest(requestId);
};

export const approveMoveOutRequest = async (
  actorId: number,
  requestId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const request = await lockMoveOutRequest(requestId, transaction);

    if (request.status !== 'pending') {
      throw appError('MOVE_OUT_REQUEST_INVALID_STATE');
    }

    const contract = await loadContract(request.contractId, transaction, true);

    if (contract.status !== 'active') {
      throw appError('CONTRACT_INVALID_STATE');
    }

    const [updated] = await MoveOutRequest.update(
      { status: 'approved', handledBy: actorId, handledAt: new Date() },
      { where: { id: requestId, status: 'pending' }, transaction },
    );

    if (updated !== 1) {
      throw appError('MOVE_OUT_REQUEST_INVALID_STATE');
    }

    await notify(
      request.requestedBy,
      'contract',
      'Yêu cầu trả phòng đã được duyệt',
      `Yêu cầu trả phòng hợp đồng ${contract.contractCode} đã được duyệt. Vui lòng phối hợp lập biên bản bàn giao trả phòng và quyết toán để hoàn tất.`,
      'move_out_request',
      requestId,
      ['in_app'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'move_out.request.approve',
        entityType: 'move_out_request',
        entityId: requestId,
        description: `Duyệt yêu cầu trả phòng hợp đồng ${contract.contractCode}.`,
        oldData: { status: 'pending' },
        newData: { status: 'approved' },
        context,
      },
      { transaction },
    );
  });

  const approved = await getRequest(requestId);

  try {
    await createSettlement(actorId, approved.contractId, {}, context);
  } catch {
    // Draft settlement is only a head start for the next step; approval already succeeded.
  }

  return approved;
};

export const rejectMoveOutRequest = async (
  actorId: number,
  requestId: number,
  input: RejectMoveOutRequestInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const request = await lockMoveOutRequest(requestId, transaction);

    if (request.status !== 'pending') {
      throw appError('MOVE_OUT_REQUEST_INVALID_STATE');
    }

    const contract = await loadContract(request.contractId, transaction);

    const [updated] = await MoveOutRequest.update(
      {
        status: 'rejected',
        rejectReason: input.rejectReason,
        handledBy: actorId,
        handledAt: new Date(),
      },
      { where: { id: requestId, status: 'pending' }, transaction },
    );

    if (updated !== 1) {
      throw appError('MOVE_OUT_REQUEST_INVALID_STATE');
    }

    await notify(
      request.requestedBy,
      'contract',
      'Yêu cầu trả phòng bị từ chối',
      `Yêu cầu trả phòng hợp đồng ${contract.contractCode} bị từ chối. Lý do: ${input.rejectReason}`,
      'move_out_request',
      requestId,
      ['in_app'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'move_out.request.reject',
        entityType: 'move_out_request',
        entityId: requestId,
        description: `Từ chối yêu cầu trả phòng hợp đồng ${contract.contractCode}.`,
        oldData: { status: 'pending' },
        newData: { status: 'rejected', rejectReason: input.rejectReason },
        context,
      },
      { transaction },
    );
  });

  return getRequest(requestId);
};
