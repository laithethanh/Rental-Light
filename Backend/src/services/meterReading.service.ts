import { UniqueConstraintError, type Transaction } from 'sequelize';
import {
  ElectricWaterUsage,
  MediaAsset,
  Room,
  RoomService,
  Service,
  type MeterReadingType,
} from '../models';
import * as repository from '../repositories/billing.repository';
import { appError } from '../utils/AppError';
import { formatMoney, toMoney } from '../utils/money';
import { isFutureVietnamPeriod } from '../utils/dateTime';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { withTransactionRetry } from '../utils/transaction';

export interface ReadingInput {
  serviceId: number;
  readingType?: MeterReadingType;
  oldValue: string;
  newValue: string;
  isMeterReset?: boolean;
  imageProofMediaId?: number | null;
}

export interface UpsertReadingsInput {
  month: number;
  year: number;
  readings: ReadingInput[];
}

export interface BulkReadingsInput {
  month: number;
  year: number;
  readings: (ReadingInput & { roomId: number })[];
}

type RoomInstance = { id: number; houseId: number };

const loadRoom = async (
  roomId: number,
  transaction: Transaction,
): Promise<RoomInstance> => {
  const room = (await Room.findByPk(roomId, {
    attributes: ['id', 'houseId'],
    transaction,
  })) as unknown as RoomInstance | null;

  if (room === null) {
    throw appError('ROOM_NOT_FOUND');
  }

  return room;
};

const validateMediaProof = async (
  mediaId: number,
  actorId: number,
  transaction: Transaction,
): Promise<void> => {
  const media = (await MediaAsset.findByPk(mediaId, {
    attributes: ['id', 'purpose', 'status', 'uploadedBy'],
    transaction,
  })) as unknown as {
    id: number;
    purpose: string;
    status: string;
    uploadedBy: number | null;
  } | null;

  const isValid =
    media !== null &&
    media.purpose === 'meter_reading' &&
    (media.status === 'uploaded' || media.status === 'attached') &&
    (media.uploadedBy === null || media.uploadedBy === actorId);

  if (!isValid) {
    throw appError('UPLOAD_NOT_FOUND');
  }
};

const applyReadings = async (
  transaction: Transaction,
  actorId: number,
  room: RoomInstance,
  month: number,
  year: number,
  readings: ReadingInput[],
): Promise<void> => {
  for (const reading of readings) {
    const readingType = reading.readingType ?? 'monthly';
    const service = (await Service.findByPk(reading.serviceId, {
      attributes: ['id', 'houseId', 'calcType'],
      transaction,
    })) as unknown as { id: number; houseId: number; calcType: string } | null;

    if (service === null || service.houseId !== room.houseId) {
      throw appError('SERVICE_NOT_FOUND');
    }

    if (service.calcType !== 'meter') {
      throw appError('METER_SERVICE_NOT_METERED');
    }

    const assignment = (await RoomService.findOne({
      where: { roomId: room.id, serviceId: reading.serviceId },
      attributes: ['roomId'],
      transaction,
    })) as unknown as { roomId: number } | null;

    if (assignment === null) {
      throw appError('METER_SERVICE_NOT_METERED', {
        message: 'Dịch vụ chưa được gán vào phòng nên không thể ghi chỉ số.',
      });
    }

    if (reading.imageProofMediaId !== undefined && reading.imageProofMediaId !== null) {
      await validateMediaProof(reading.imageProofMediaId, actorId, transaction);
    }

    const oldValue = toMoney(reading.oldValue);
    const newValue = toMoney(reading.newValue);
    const isMeterReset = reading.isMeterReset === true;

    if (!isMeterReset && newValue.lessThan(oldValue)) {
      throw appError('METER_VALUE_INVALID');
    }

    if (readingType === 'monthly' && !isMeterReset) {
      const previousMonth = month === 1 ? 12 : month - 1;
      const previousYear = month === 1 ? year - 1 : year;
      const previous = (await ElectricWaterUsage.findOne({
        where: {
          roomId: room.id,
          serviceId: reading.serviceId,
          readingType: 'monthly',
          year: previousYear,
          month: previousMonth,
        },
        attributes: ['id', 'newValue'],
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as unknown as { id: number; newValue: string } | null;

      if (previous !== null && !toMoney(previous.newValue).eq(oldValue)) {
        throw appError('METER_VALUE_INVALID', {
          message: 'Chỉ số đầu kỳ phải bằng chỉ số cuối kỳ của tháng trước.',
        });
      }
    }

    const usageValue = isMeterReset ? newValue : newValue.minus(oldValue);

    if (usageValue.lessThan(0)) {
      throw appError('METER_VALUE_INVALID');
    }

    const existing = (await ElectricWaterUsage.findOne({
      where: {
        roomId: room.id,
        serviceId: reading.serviceId,
        readingType,
        year,
        month,
      },
      attributes: ['id', 'billId'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as { id: number; billId: number | null } | null;

    const values = {
      oldValue: formatMoney(oldValue),
      newValue: formatMoney(newValue),
      isMeterReset,
      usageValue: formatMoney(usageValue),
      imageProofMediaId: reading.imageProofMediaId ?? null,
      recordedBy: actorId,
    };

    if (existing !== null) {
      if (existing.billId !== null) {
        throw appError('METER_READING_LOCKED');
      }

      await ElectricWaterUsage.update(values, {
        where: { id: existing.id },
        transaction,
      });
      continue;
    }

    try {
      await ElectricWaterUsage.create(
        {
          roomId: room.id,
          serviceId: reading.serviceId,
          readingType,
          month,
          year,
          ...values,
        },
        { transaction },
      );
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw mapUniqueConstraintError(error);
      }

      throw error;
    }
  }
};

const assertPeriodNotFuture = (month: number, year: number): void => {
  if (isFutureVietnamPeriod(year, month)) {
    throw appError('VALIDATION_ERROR', {
      message: 'Không thể ghi chỉ số cho tháng trong tương lai.',
    });
  }
};

export const upsertRoomReadings = async (
  actorId: number,
  roomId: number,
  input: UpsertReadingsInput,
): Promise<repository.MeterReadingRow[]> => {
  assertPeriodNotFuture(input.month, input.year);
  await withTransactionRetry(async (transaction) => {
    const room = await loadRoom(roomId, transaction);
    await applyReadings(transaction, actorId, room, input.month, input.year, input.readings);
  });

  const room = (await Room.findByPk(roomId, {
    attributes: ['id', 'houseId'],
  })) as unknown as RoomInstance | null;

  if (room === null) {
    throw appError('ROOM_NOT_FOUND');
  }

  return repository.listMeterReadings(room.houseId, {
    roomId,
    month: input.month,
    year: input.year,
  });
};

export const upsertBulkReadings = async (
  actorId: number,
  houseId: number,
  input: BulkReadingsInput,
): Promise<repository.MeterReadingRow[]> => {
  assertPeriodNotFuture(input.month, input.year);
  const roomIds = [...new Set(input.readings.map((reading) => reading.roomId))];

  await withTransactionRetry(async (transaction) => {
    const rooms = new Map<number, RoomInstance>();

    for (const roomId of roomIds) {
      const room = await loadRoom(roomId, transaction);

      if (room.houseId !== houseId) {
        throw appError('ROOM_NOT_FOUND');
      }

      rooms.set(roomId, room);
    }

    for (const roomId of roomIds) {
      const readings = input.readings.filter((reading) => reading.roomId === roomId);
      const room = rooms.get(roomId);

      if (room === undefined) {
        throw appError('ROOM_NOT_FOUND');
      }

      await applyReadings(transaction, actorId, room, input.month, input.year, readings);
    }
  });

  return repository.listMeterReadings(houseId, {
    month: input.month,
    year: input.year,
  });
};

export const listHouseReadings = async (
  houseId: number,
  filter: {
    year?: number;
    month?: number;
    roomId?: number;
    readingType?: MeterReadingType;
  },
): Promise<repository.MeterReadingRow[]> => repository.listMeterReadings(houseId, filter);
