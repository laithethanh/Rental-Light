import { Op, Transaction, UniqueConstraintError } from 'sequelize';
import {
  House,
  RENTAL_REQUEST_STATUSES,
  RentalRequest,
  Room,
  type HouseAttributes,
  type HouseCreationAttributes,
  type RentalRequestAttributes,
  type RentalRequestCreationAttributes,
  type RentalRequestStatus,
  type RoomAttributes,
  type RoomCreationAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';
import * as publicRepository from '../repositories/public.repository';
import * as repository from '../repositories/rentalRequest.repository';
import { appError } from '../utils/AppError';
import { vietnamTimeToUtc } from '../utils/dateTime';
import { logger } from '../utils/logger';
import { withTransactionRetry } from '../utils/transaction';
import {
  notifyEvent,
  notifyHouseAudience,
} from './notification.service';
import type { NotificationEventKey } from './notification.templates';

type RentalRequestInstance = ModelInstance<
  RentalRequestAttributes,
  RentalRequestCreationAttributes
>;
type RoomInstance = ModelInstance<RoomAttributes, RoomCreationAttributes>;
type HouseInstance = ModelInstance<HouseAttributes, HouseCreationAttributes>;

const BOOKABLE_ROOM_STATUSES: ReadonlySet<string> = new Set([
  'available',
  'partially_rented',
]);

const MIN_LEAD_MS = 2 * 60 * 60 * 1000;
const MAX_LEAD_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PENDING_REQUESTS = 5;
const STALE_PENDING_MS = 48 * 60 * 60 * 1000;
const EXPIRY_INTERVAL_MS = 10 * 60 * 1000;
const EXPIRY_BATCH_SIZE = 200;

export interface CreateRentalRequestInput {
  roomId: number;
  appointmentDate: Date;
  quantityPeople: number;
  expectedMoveInDate?: string | null;
  note?: string | null;
}

export interface RentalRequestListInput {
  cursor?: string;
  limit: number;
  status?: RentalRequestStatus;
}

export interface HouseRentalRequestListInput extends RentalRequestListInput {
  from?: string;
  to?: string;
}

export interface RentalRequestView {
  id: number;
  room: {
    id: number;
    roomNumber: string;
    priceRoom: string;
    status: string;
    depositAmount: string;
    house: {
      id: number;
      name: string;
      slug: string;
      address: string;
    };
  };
  appointmentDate: Date;
  quantityPeople: number;
  expectedMoveInDate: string | null;
  note: string | null;
  status: RentalRequestStatus;
  rejectReason: string | null;
  allowDirectPayment: boolean;
  handledBy: number | null;
  handledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface HouseRentalRequestView extends RentalRequestView {
  tenant: {
    id: number;
    fullName: string | null;
    phone: string | null;
  };
}

const cursorOf = (row: { createdAt: Date; id: number }): string =>
  Buffer.from(`${row.createdAt.toISOString()}|${row.id}`).toString('base64url');

const parseCursor = (
  cursor: string,
): { createdAt: Date; id: number } => {
  const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
  const separator = decoded.lastIndexOf('|');
  const rawDate = decoded.slice(0, separator);
  const id = Number(decoded.slice(separator + 1));

  if (
    separator <= 0 ||
    !Number.isInteger(id) ||
    id <= 0 ||
    Number.isNaN(Date.parse(rawDate))
  ) {
    throw appError('VALIDATION_ERROR', {
      message: 'Cursor không hợp lệ.',
      details: [{ path: 'cursor', message: 'Cursor không hợp lệ.' }],
    });
  }

  return { createdAt: new Date(rawDate), id };
};

const toView = (row: repository.RentalRequestTenantRow): RentalRequestView => ({
  id: row.id,
  room: {
    id: row.roomId,
    roomNumber: row.roomNumber,
    priceRoom: row.priceRoom,
    status: row.roomStatus,
    depositAmount: row.depositAmount,
    house: {
      id: row.houseId,
      name: row.houseName,
      slug: row.houseSlug,
      address: row.houseAddress,
    },
  },
  appointmentDate: row.appointmentDate,
  quantityPeople: row.quantityPeople,
  expectedMoveInDate: row.expectedMoveInDate,
  note: row.note,
  status: row.status,
  rejectReason: row.rejectReason,
  allowDirectPayment:
    row.allowDirectPayment === true || Number(row.allowDirectPayment) === 1,
  handledBy: row.handledBy,
  handledAt: row.handledAt,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

const toHouseView = (row: repository.RentalRequestHouseRow): HouseRentalRequestView => ({
  ...toView(row),
  tenant: {
    id: row.tenantId,
    fullName: row.tenantName,
    phone: row.tenantPhone,
  },
});

const assertAppointmentTime = (appointmentDate: Date): void => {
  const appointment = appointmentDate.getTime();
  const now = Date.now();

  if (
    Number.isNaN(appointment) ||
    appointment < now + MIN_LEAD_MS ||
    appointment > now + MAX_LEAD_MS
  ) {
    throw appError('APPOINTMENT_TIME_INVALID', {
      details: [
        {
          path: 'appointmentDate',
          message: 'Thời gian hẹn phải cách hiện tại ít nhất 2 giờ và không quá 30 ngày.',
        },
      ],
    });
  }
};

const assertRoomBookable = async (
  room: RoomInstance,
  house: HouseInstance,
  quantityPeople: number,
): Promise<void> => {
  if (
    !room.isListed ||
    !BOOKABLE_ROOM_STATUSES.has(room.status) ||
    room.currentPeople >= room.maxPeople ||
    house.listingStatus !== 'published'
  ) {
    throw appError('ROOM_NOT_AVAILABLE');
  }

  if (!(await publicRepository.hasActivePaidListingForRoom(room.id))) {
    throw appError('ROOM_NOT_AVAILABLE');
  }

  if (room.currentPeople + quantityPeople > room.maxPeople) {
    const remaining = Math.max(0, room.maxPeople - room.currentPeople);
    throw appError('PEOPLE_COUNT_INVALID', {
      details: [
        {
          path: 'quantityPeople',
          message: `Phòng chỉ còn ${remaining} chỗ trống.`,
        },
      ],
    });
  }
};

const loadContext = async (
  request: RentalRequestInstance,
  transaction: Transaction,
): Promise<{ room: RoomInstance; house: HouseInstance }> => {
  const room = (await Room.findByPk(request.roomId, {
    attributes: ['id', 'roomNumber', 'houseId', 'priceRoom', 'status', 'depositAmount'],
    transaction,
  })) as RoomInstance | null;

  if (room === null) {
    throw appError('ROOM_NOT_FOUND');
  }

  const house = (await House.findByPk(room.houseId, {
    attributes: ['id', 'name', 'slug', 'address', 'landlordId', 'listingStatus', 'allowDirectPayment'],
    transaction,
  })) as HouseInstance | null;

  if (house === null) {
    throw appError('HOUSE_NOT_FOUND');
  }

  return { room, house };
};

const payloadOf = (
  request: RentalRequestInstance,
  room: RoomInstance,
  house: HouseInstance,
  rejectReason?: string | null,
) => ({
  roomNumber: room.roomNumber,
  houseName: house.name,
  appointmentDate: request.appointmentDate,
  rejectReason: rejectReason ?? null,
});

export const createRentalRequest = async (
  userId: number,
  input: CreateRentalRequestInput,
): Promise<RentalRequestView> => {
  assertAppointmentTime(input.appointmentDate);

  try {
    return await withTransactionRetry(async (transaction) => {
    const room = (await Room.findByPk(input.roomId, {
      transaction,
      lock: Transaction.LOCK.UPDATE,
    })) as RoomInstance | null;

    if (room === null) {
      throw appError('ROOM_NOT_FOUND');
    }

    const house = (await House.findByPk(room.houseId, {
      attributes: ['id', 'name', 'slug', 'address', 'landlordId', 'listingStatus', 'allowDirectPayment'],
      transaction,
    })) as HouseInstance | null;

    if (house === null) {
      throw appError('ROOM_NOT_FOUND');
    }

    await assertRoomBookable(room, house, input.quantityPeople);

    const duplicate = await RentalRequest.findOne({
      where: {
        userId,
        roomId: input.roomId,
        status: { [Op.in]: ['pending', 'confirmed'] },
      },
      attributes: ['id'],
      transaction,
    });

    if (duplicate !== null) {
      throw appError('RENTAL_REQUEST_DUPLICATE');
    }

    const pendingCount = await RentalRequest.count({
      where: { userId, status: 'pending' },
      transaction,
    });

    if (pendingCount >= MAX_PENDING_REQUESTS) {
      throw appError('RENTAL_REQUEST_LIMIT_REACHED');
    }

    const created = await RentalRequest.create(
      {
        userId,
        roomId: input.roomId,
        appointmentDate: input.appointmentDate,
        quantityPeople: input.quantityPeople,
        expectedMoveInDate: input.expectedMoveInDate ?? null,
        note: input.note ?? null,
        status: 'pending',
        rejectReason: null,
        handledBy: null,
        handledAt: null,
      },
      { transaction },
    );

    const createdRequest = created as RentalRequestInstance;

    await notifyHouseAudience(
      room.houseId,
      'rental_request.created',
      payloadOf(createdRequest, room, house),
      { type: 'rental_request', id: createdRequest.id },
      { transaction },
    );

    return toView({
      ...(createdRequest.get({ plain: true }) as RentalRequestAttributes),
      roomNumber: room.roomNumber,
      priceRoom: room.priceRoom,
      roomStatus: room.status,
      depositAmount: room.depositAmount,
      houseId: room.houseId,
      houseName: house.name,
      houseSlug: house.slug,
      houseAddress: house.address,
      allowDirectPayment: house.allowDirectPayment,
    });
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      throw appError('RENTAL_REQUEST_DUPLICATE');
    }
    throw error;
  }
};

export const listMyRentalRequests = async (
  userId: number,
  input: RentalRequestListInput,
): Promise<{ items: RentalRequestView[]; nextCursor: string | null }> => {
  const cursor = input.cursor === undefined ? undefined : parseCursor(input.cursor);
  const rows = await repository.listRentalRequestsForTenant(userId, {
    cursor,
    status: input.status,
    limit: input.limit + 1,
  });

  const hasMore = rows.length > input.limit;
  const page = hasMore ? rows.slice(0, input.limit) : rows;

  return {
    items: page.map(toView),
    nextCursor:
      hasMore && page.length > 0 ? cursorOf(page[page.length - 1]) : null,
  };
};

const parseAppointmentRange = (
  input: Pick<HouseRentalRequestListInput, 'from' | 'to'>,
): { appointmentFrom?: Date; appointmentTo?: Date } => {
  const appointmentFrom =
    input.from === undefined
      ? undefined
      : vietnamTimeToUtc(`${input.from}T00:00:00`);
  const appointmentTo =
    input.to === undefined
      ? undefined
      : new Date(
          vietnamTimeToUtc(`${input.to}T00:00:00`).getTime() + 24 * 60 * 60 * 1000,
        );

  if (
    appointmentFrom !== undefined &&
    appointmentTo !== undefined &&
    appointmentFrom.getTime() >= appointmentTo.getTime()
  ) {
    throw appError('VALIDATION_ERROR', {
      message: 'Khoảng thời gian không hợp lệ.',
      details: [{ path: 'from', message: 'Ngày bắt đầu phải trước ngày kết thúc.' }],
    });
  }

  return { appointmentFrom, appointmentTo };
};

const buildHouseRentalRequestCounts = async (
  houseId: number,
  input: Pick<HouseRentalRequestListInput, 'from' | 'to'>,
): Promise<Record<string, number>> => {
  const { appointmentFrom, appointmentTo } = parseAppointmentRange(input);
  const rows = await repository.countRentalRequestsForHouse(houseId, {
    appointmentFrom,
    appointmentTo,
  });
  const counts: Record<string, number> = { all: 0 };

  for (const status of RENTAL_REQUEST_STATUSES) {
    counts[status] = 0;
  }
  for (const row of rows) {
    const count = Number(row.count);
    counts[row.status] = count;
    counts.all = (counts.all ?? 0) + count;
  }

  return counts;
};

export const getHouseRentalRequestCounts = (
  houseId: number,
  input: Pick<HouseRentalRequestListInput, 'from' | 'to'>,
): Promise<Record<string, number>> => buildHouseRentalRequestCounts(houseId, input);

export const listHouseRentalRequests = async (
  houseId: number,
  input: HouseRentalRequestListInput,
): Promise<{ items: HouseRentalRequestView[]; nextCursor: string | null }> => {
  const cursor = input.cursor === undefined ? undefined : parseCursor(input.cursor);
  const { appointmentFrom, appointmentTo } = parseAppointmentRange(input);

  const rows = await repository.listRentalRequestsForHouse(houseId, {
    cursor,
    status: input.status,
    appointmentFrom,
    appointmentTo,
    limit: input.limit + 1,
  });

  const hasMore = rows.length > input.limit;
  const page = hasMore ? rows.slice(0, input.limit) : rows;

  return {
    items: page.map(toHouseView),
    nextCursor:
      hasMore && page.length > 0 ? cursorOf(page[page.length - 1]) : null,
  };
};

interface TransitionOptions {
  requestId: number;
  actorId: number;
  allowedFrom: RentalRequestStatus[];
  to: RentalRequestStatus;
  eventKey?: NotificationEventKey;
  audience?: 'tenant' | 'house';
  rejectReason?: string | null;
  clearHandler?: boolean;
  requireOwner?: boolean;
}

const applyTransition = async (
  options: TransitionOptions,
): Promise<RentalRequestView> =>
  withTransactionRetry(async (transaction) => {
    const request = (await RentalRequest.findByPk(options.requestId, {
      transaction,
      lock: Transaction.LOCK.UPDATE,
    })) as RentalRequestInstance | null;

    if (request === null) {
      throw appError('RENTAL_REQUEST_NOT_FOUND');
    }

    if (options.requireOwner === true && request.userId !== options.actorId) {
      throw appError('FORBIDDEN');
    }

    if (!options.allowedFrom.includes(request.status)) {
      throw appError('RENTAL_REQUEST_INVALID_STATE');
    }

    const now = new Date();
    const updates: Partial<RentalRequestAttributes> = { status: options.to };

    if (options.clearHandler === true) {
      updates.handledBy = null;
      updates.handledAt = null;
    } else {
      updates.handledBy = options.actorId;
      updates.handledAt = now;
    }

    if (options.to === 'rejected') {
      updates.rejectReason = options.rejectReason ?? null;
    }

    await request.update(updates, { transaction });

    const { room, house } = await loadContext(request, transaction);

    if (options.eventKey !== undefined && options.audience !== undefined) {
      const payload = payloadOf(request, room, house, options.rejectReason);
      const related = { type: 'rental_request', id: request.id };

      if (options.audience === 'tenant') {
        await notifyEvent(options.eventKey, request.userId, payload, related, {
          transaction,
        });
      } else {
        await notifyHouseAudience(room.houseId, options.eventKey, payload, related, {
          transaction,
        });
      }
    }

    return toView({
      ...(request.get({ plain: true }) as RentalRequestAttributes),
      roomNumber: room.roomNumber,
      priceRoom: room.priceRoom,
      roomStatus: room.status,
      depositAmount: room.depositAmount,
      houseId: room.houseId,
      houseName: house.name,
      houseSlug: house.slug,
      houseAddress: house.address,
      allowDirectPayment: house.allowDirectPayment,
    });
  });

export const confirmRentalRequest = async (
  actorId: number,
  requestId: number,
): Promise<RentalRequestView> =>
  applyTransition({
    requestId,
    actorId,
    allowedFrom: ['pending'],
    to: 'confirmed',
    eventKey: 'rental_request.confirmed',
    audience: 'tenant',
  });

export const rejectRentalRequest = async (
  actorId: number,
  requestId: number,
  rejectReason: string,
): Promise<RentalRequestView> =>
  applyTransition({
    requestId,
    actorId,
    allowedFrom: ['pending'],
    to: 'rejected',
    eventKey: 'rental_request.rejected',
    audience: 'tenant',
    rejectReason,
  });

export const markRentalRequestViewed = async (
  actorId: number,
  requestId: number,
): Promise<RentalRequestView> =>
  applyTransition({
    requestId,
    actorId,
    allowedFrom: ['confirmed'],
    to: 'viewed',
  });

export const markRentalRequestNoShow = async (
  actorId: number,
  requestId: number,
): Promise<RentalRequestView> =>
  applyTransition({
    requestId,
    actorId,
    allowedFrom: ['confirmed'],
    to: 'no_show',
  });

export const cancelRentalRequest = async (
  actorId: number,
  requestId: number,
): Promise<RentalRequestView> =>
  applyTransition({
    requestId,
    actorId,
    allowedFrom: ['pending', 'confirmed', 'viewed'],
    to: 'canceled',
    eventKey: 'rental_request.canceled',
    audience: 'house',
    requireOwner: true,
  });

/**
 * Closes a rental request once the visitor has committed through a deposit or
 * contract. Called by the deposit/contract services inside their transaction;
 * the conditional update makes it safe to call more than once.
 */
export const completeRentalRequestFromBooking = async (
  rentalRequestId: number,
  transaction: Transaction,
): Promise<boolean> => {
  const [affected] = await RentalRequest.update(
    { status: 'completed', handledAt: new Date() },
    {
      where: {
        id: rentalRequestId,
        status: { [Op.in]: ['pending', 'confirmed', 'viewed', 'no_show'] },
      },
      transaction,
    },
  );

  return affected > 0;
};

let expiryTimer: NodeJS.Timeout | undefined;

export const expireStaleRentalRequests = async (
  now: Date = new Date(),
): Promise<number> => {
  const threshold = new Date(now.getTime() - STALE_PENDING_MS);
  const stale = (await RentalRequest.findAll({
    where: { status: 'pending', createdAt: { [Op.lt]: threshold } },
    attributes: ['id'],
    order: [['id', 'ASC']],
    limit: EXPIRY_BATCH_SIZE,
  })) as RentalRequestInstance[];

  let expired = 0;

  for (const row of stale) {
    try {
      const didExpire = await withTransactionRetry(async (transaction) => {
        const request = (await RentalRequest.findByPk(row.id, {
          transaction,
          lock: Transaction.LOCK.UPDATE,
        })) as RentalRequestInstance | null;

        if (
          request === null ||
          request.status !== 'pending' ||
          request.createdAt.getTime() >= threshold.getTime()
        ) {
          return false;
        }

        await request.update(
          {
            status: 'canceled',
            handledBy: null,
            handledAt: null,
            rejectReason: null,
          },
          { transaction },
        );

        try {
          const { room, house } = await loadContext(request, transaction);

          await notifyEvent(
            'rental_request.expired',
            request.userId,
            payloadOf(request, room, house),
            { type: 'rental_request', id: request.id },
            { transaction, dedupePerDay: true },
          );
        } catch {
          // The request is already canceled; a notification failure must not
          // roll back the status change or abort the rest of the batch.
          logger.error('rental_request_expiry_failed', {
            operation: 'rental_request_expiry',
            reason: 'notify_error',
          });
        }

        return true;
      });

      if (didExpire) {
        expired += 1;
      }
    } catch {
      logger.error('rental_request_expiry_failed', {
        operation: 'rental_request_expiry',
        reason: 'item_error',
      });
    }
  }

  return expired;
};

const runExpiryJob = (): void => {
  void expireStaleRentalRequests().catch(() => {
    logger.error('rental_request_expiry_failed', {
      operation: 'rental_request_expiry',
      reason: 'job_error',
    });
  });
};

export const startRentalRequestExpiryJob = (): void => {
  if (expiryTimer !== undefined) {
    return;
  }

  expiryTimer = setInterval(runExpiryJob, EXPIRY_INTERVAL_MS);
  expiryTimer.unref();
};

export const stopRentalRequestExpiryJob = (): void => {
  if (expiryTimer !== undefined) {
    clearInterval(expiryTimer);
    expiryTimer = undefined;
  }
};
