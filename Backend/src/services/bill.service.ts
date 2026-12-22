import Decimal from 'decimal.js';
import {
  Op,
  QueryTypes,
  UniqueConstraintError,
  type Transaction,
} from 'sequelize';
import {
  BankAccount,
  Bill,
  BillDetail,
  Contract,
  ContractRentChange,
  ElectricWaterUsage,
  Room,
  Service,
  sequelize,
  type BillDetailItemType,
} from '../models';
import * as repository from '../repositories/billing.repository';
import { bankAccountCipher } from '../config/fieldEncryption';
import { appError, AppError } from '../utils/AppError';
import { generateBusinessCode } from '../utils/businessCode';
import { getVietnamTimeParts, isFutureVietnamPeriod } from '../utils/dateTime';
import { formatMoney, formatVnd, toMoney } from '../utils/money';
import { buildVietQrImageUrl } from '../utils/vietqr';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { notify } from './notification.service';
import type { RequestContext } from './session.service';

const DAY_MS = 24 * 60 * 60 * 1000;

const round2 = (value: Decimal): Decimal =>
  value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

const pad = (value: number): string => String(value).padStart(2, '0');

const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

const parseDateOnly = (value: string): Date => new Date(`${value}T00:00:00Z`);

const toDateOnly = (value: Date): string => value.toISOString().slice(0, 10);

const addDays = (value: string, days: number): string =>
  toDateOnly(new Date(parseDateOnly(value).getTime() + days * DAY_MS));

const inclusiveDays = (start: string, end: string): number =>
  Math.floor((parseDateOnly(end).getTime() - parseDateOnly(start).getTime()) / DAY_MS) + 1;

const todayInVietnam = (): string => {
  const { year, month, day } = getVietnamTimeParts(new Date());
  return `${year}-${pad(month)}-${pad(day)}`;
};

const dateOnlyInVietnam = (value: Date | string): string => {
  const date = value instanceof Date ? value : new Date(value);
  const parts = getVietnamTimeParts(date);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
};

const contractEndDate = (contract: repository.ContractBillingRow): string | null => {
  const candidates = [contract.endDate, contract.terminatedAt ? dateOnlyInVietnam(contract.terminatedAt) : null]
    .filter((value): value is string => value !== null)
    .sort();

  return candidates[0] ?? null;
};

const dueDateForPeriod = (
  paymentDueDay: number,
  year: number,
  month: number,
): string => {
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const dueDay = Math.min(
    Math.max(1, Number(paymentDueDay)),
    daysInMonth(nextYear, nextMonth),
  );

  return `${nextYear}-${pad(nextMonth)}-${pad(dueDay)}`;
};

interface BillDetailDraft {
  itemType: BillDetailItemType;
  serviceId: number | null;
  description: string;
  oldValue: string | null;
  newValue: string | null;
  quantity: string;
  unit: string | null;
  unitPrice: string;
  subTotal: string;
}

interface ComputedBill {
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  roomAmount: Decimal;
  serviceAmount: Decimal;
  otherAmount: Decimal;
  discountAmount: Decimal;
  lateFee: Decimal;
  totalAmount: Decimal;
  details: BillDetailDraft[];
  usageIds: number[];
}

interface RentSegment {
  start: string;
  end: string;
  days: number;
  amount: Decimal;
}

const monthIndex = (year: number, month: number): number => year * 12 + (month - 1);

const monthFromIndex = (index: number): { year: number; month: number } => ({
  year: Math.floor(index / 12),
  month: (index % 12) + 1,
});

const monthBounds = (
  year: number,
  month: number,
): { periodStart: string; periodEnd: string } => ({
  periodStart: `${year}-${pad(month)}-01`,
  periodEnd: `${year}-${pad(month)}-${pad(daysInMonth(year, month))}`,
});

const dateOnlyMonthIndex = (value: string): number => {
  const [year, month] = value.split('-').map(Number);
  return monthIndex(year, month);
};

type ComputeResult =
  | { status: 'ok'; bill: ComputedBill }
  | { status: 'no_period' }
  | { status: 'missing'; missingServices: string[] };

type ProcessResult =
  | { status: 'created'; bill: GeneratedBill }
  | { status: 'exists' }
  | { status: 'no_period' }
  | { status: 'not_cycle_end' }
  | { status: 'missing'; missingServices: string[] };

const BILLABLE_CONTRACT_STATUSES = new Set([
  'active',
  'finished',
  'liquidated',
  'terminated',
]);

export interface GenerateBillsInput {
  month: number;
  year: number;
  dryRun?: boolean;
  contractIds?: number[];
}

export interface GeneratedBill {
  billId?: number;
  billCode?: string;
  contractId: number;
  roomNumber: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  roomAmount: string;
  serviceAmount: string;
  otherAmount: string;
  discountAmount: string;
  lateFee: string;
  totalAmount: string;
}

export interface SkippedBill {
  contractId: number;
  roomNumber: string;
  reason: 'exists' | 'no_period' | 'not_cycle_end' | 'missing_meter_reading' | 'error';
  missingServices?: string[];
  message?: string;
}

export interface GenerateBillsResult {
  dryRun: boolean;
  month: number;
  year: number;
  created: GeneratedBill[];
  skipped: SkippedBill[];
}

const buildRentSegments = (
  monthlyRent: string,
  changes: { newRent: string; effectiveFrom: string }[],
  effectiveStart: string,
  effectiveEnd: string,
  dayCount: number,
): RentSegment[] => {
  const segments: RentSegment[] = [];
  let rent = toMoney(monthlyRent);
  let cursor = effectiveStart;

  for (const change of changes) {
    const effectiveFrom = String(change.effectiveFrom);

    if (effectiveFrom <= effectiveStart) {
      rent = toMoney(change.newRent);
      continue;
    }

    if (effectiveFrom > effectiveEnd) {
      break;
    }

    const segmentEnd = addDays(effectiveFrom, -1);

    if (segmentEnd >= cursor) {
      const days = inclusiveDays(cursor, segmentEnd);
      segments.push({
        start: cursor,
        end: segmentEnd,
        days,
        amount: round2(rent.mul(days).div(dayCount)),
      });
    }

    cursor = effectiveFrom;
    rent = toMoney(change.newRent);
  }

  const days = inclusiveDays(cursor, effectiveEnd);
  segments.push({
    start: cursor,
    end: effectiveEnd,
    days,
    amount: round2(rent.mul(days).div(dayCount)),
  });

  return segments;
};

interface MeterUsageRow {
  id: number;
  readingType: 'monthly' | 'move_in' | 'move_out';
  oldValue: string;
  newValue: string;
  usageValue: string;
  billId: number | null;
}

const findMeterUsages = async (
  roomId: number,
  serviceId: number,
  year: number,
  month: number,
  transaction: import('sequelize').Transaction,
): Promise<Map<string, MeterUsageRow>> => {
  const rows = (await ElectricWaterUsage.findAll({
    where: {
      roomId,
      serviceId,
      year,
      month,
      readingType: { [Op.in]: ['monthly', 'move_in', 'move_out'] },
    },
    attributes: ['id', 'readingType', 'oldValue', 'newValue', 'usageValue', 'billId'],
    order: [['id', 'ASC']],
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as MeterUsageRow[];

  return new Map(rows.map((row) => [row.readingType, row]));
};

const computeBill = async (
  contract: repository.ContractBillingRow,
  year: number,
  month: number,
  periodStart: string,
  periodEnd: string,
  transaction: import('sequelize').Transaction,
): Promise<ComputeResult> => {
  const effectiveStart =
    contract.startDate > periodStart ? contract.startDate : periodStart;
  const contractEnd = contractEndDate(contract);
  const effectiveEnd =
    contractEnd !== null && contractEnd < periodEnd ? contractEnd : periodEnd;

  if (effectiveEnd < effectiveStart) {
    return { status: 'no_period' };
  }

  const dayCount = daysInMonth(year, month);
  const contractDays = inclusiveDays(effectiveStart, effectiveEnd);
  const changes = (await ContractRentChange.findAll({
    where: { contractId: contract.contractId },
    attributes: ['newRent', 'effectiveFrom'],
    order: [
      ['effectiveFrom', 'ASC'],
      ['id', 'ASC'],
    ],
    transaction,
  })) as unknown as { newRent: string; effectiveFrom: string }[];

  const segments = buildRentSegments(
    contract.monthlyRent,
    changes,
    effectiveStart,
    effectiveEnd,
    dayCount,
  );

  const details: BillDetailDraft[] = [];
  let roomAmount = new Decimal(0);

  for (const segment of segments) {
    roomAmount = roomAmount.plus(segment.amount);
    const dailyRate = segment.days > 0 ? round2(segment.amount.div(segment.days)) : segment.amount;
    const isWholeMonth = segment.start === periodStart && segment.end === periodEnd;

    details.push({
      itemType: 'room',
      serviceId: null,
      description: isWholeMonth
        ? `Tiền phòng tháng ${month}/${year}`
        : `Tiền phòng ${segment.start} đến ${segment.end}`,
      oldValue: null,
      newValue: null,
      quantity: formatMoney(segment.days),
      unit: 'ngày',
      unitPrice: formatMoney(dailyRate),
      subTotal: formatMoney(segment.amount),
    });
  }

  const roomServices = await repository.listRoomServicesForBilling(contract.roomId);
  const usageIds: number[] = [];
  const missingServices: string[] = [];
  let serviceAmount = new Decimal(0);
  const linkUsage = (usage: MeterUsageRow): void => {
    if (usage.billId === null && !usageIds.includes(usage.id)) {
      usageIds.push(usage.id);
    }
  };

  for (const roomService of roomServices) {
    const unitPrice = toMoney(
      roomService.customPrice ??
        (await repository.findEffectiveServicePrice(
          roomService.serviceId,
          effectiveEnd,
          roomService.price,
        )),
    );

    let quantity = new Decimal(0);
    let oldValue: string | null = null;
    let newValue: string | null = null;
    let description = roomService.name;

    if (roomService.calcType === 'meter') {
      const usages = await findMeterUsages(
        contract.roomId,
        roomService.serviceId,
        year,
        month,
        transaction,
      );
      const monthly = usages.get('monthly') ?? null;
      const moveIn = usages.get('move_in') ?? null;
      const moveOut = usages.get('move_out') ?? null;
      const isPartialStart = effectiveStart > periodStart;
      const isPartialEnd = effectiveEnd < periodEnd;
      let meterResolved = false;

      if (isPartialStart && isPartialEnd && moveIn !== null && moveOut !== null) {
        const movedUsage = round2(toMoney(moveOut.newValue).minus(toMoney(moveIn.oldValue)));

        if (movedUsage.isNegative()) {
          throw appError('METER_VALUE_INVALID', {
            message: 'Chỉ số chuyển đi không được nhỏ hơn chỉ số chuyển vào.',
          });
        }

        quantity = movedUsage;
        oldValue = formatMoney(moveIn.oldValue);
        newValue = formatMoney(moveOut.newValue);
        linkUsage(moveIn);
        linkUsage(moveOut);
        meterResolved = true;
      } else if (isPartialEnd && !isPartialStart && moveOut !== null) {
        quantity = toMoney(moveOut.usageValue);
        oldValue = formatMoney(moveOut.oldValue);
        newValue = formatMoney(moveOut.newValue);
        linkUsage(moveOut);
        meterResolved = true;
      } else if (isPartialStart && !isPartialEnd && moveIn !== null && monthly !== null) {
        const movedUsage = round2(toMoney(monthly.newValue).minus(toMoney(moveIn.oldValue)));

        if (movedUsage.isNegative()) {
          throw appError('METER_VALUE_INVALID', {
            message: 'Chỉ số cuối kỳ không được nhỏ hơn chỉ số chuyển vào.',
          });
        }

        quantity = movedUsage;
        oldValue = formatMoney(moveIn.oldValue);
        newValue = formatMoney(monthly.newValue);
        linkUsage(moveIn);
        linkUsage(monthly);
        meterResolved = true;
      } else if (monthly !== null) {
        const totalUsage = toMoney(monthly.usageValue);

        if (isPartialStart || isPartialEnd) {
          quantity = round2(totalUsage.mul(contractDays).div(dayCount));
          description = `${roomService.name} (${contractDays}/${dayCount} ngày)`;
        } else {
          quantity = totalUsage;
        }

        oldValue = formatMoney(monthly.oldValue);
        newValue = formatMoney(monthly.newValue);
        linkUsage(monthly);
        meterResolved = true;
      }

      if (!meterResolved) {
        missingServices.push(roomService.name);
        continue;
      }
    } else if (roomService.calcType === 'per_person') {
      const occupants = await repository.countActiveOccupants(
        contract.contractId,
        effectiveEnd,
      );
      quantity = new Decimal(Math.max(1, occupants));
    } else if (roomService.calcType === 'per_room') {
      quantity = new Decimal(1);
    } else {
      quantity = toMoney(roomService.quantity);
    }

    const subTotal = round2(quantity.mul(unitPrice));
    serviceAmount = serviceAmount.plus(subTotal);

    details.push({
      itemType: 'service',
      serviceId: roomService.serviceId,
      description,
      oldValue,
      newValue,
      quantity: formatMoney(quantity),
      unit: roomService.unit,
      unitPrice: formatMoney(unitPrice),
      subTotal: formatMoney(subTotal),
    });
  }

  if (missingServices.length > 0) {
    return { status: 'missing', missingServices };
  }

  const otherAmount = new Decimal(0);
  const discountAmount = new Decimal(0);
  const lateFee = new Decimal(0);
  const totalAmount = round2(
    roomAmount.plus(serviceAmount).plus(otherAmount).minus(discountAmount).plus(lateFee),
  );

  const dueDate = dueDateForPeriod(contract.paymentDueDay, year, month);

  return {
    status: 'ok',
    bill: {
      periodStart: effectiveStart,
      periodEnd: effectiveEnd,
      dueDate,
      roomAmount: round2(roomAmount),
      serviceAmount: round2(serviceAmount),
      otherAmount,
      discountAmount,
      lateFee,
      totalAmount,
      details,
      usageIds,
    },
  };
};

const summaryOf = async (
  contract: repository.ContractBillingRow,
  bill: ComputedBill,
): Promise<GeneratedBill> => ({
  contractId: contract.contractId,
  roomNumber: contract.roomNumber,
  periodStart: bill.periodStart,
  periodEnd: bill.periodEnd,
  dueDate: bill.dueDate,
  roomAmount: formatMoney(bill.roomAmount),
  serviceAmount: formatMoney(bill.serviceAmount),
  otherAmount: formatMoney(bill.otherAmount),
  discountAmount: formatMoney(bill.discountAmount),
  lateFee: formatMoney(bill.lateFee),
  totalAmount: formatMoney(bill.totalAmount),
});

const insertBill = async (
  contract: repository.ContractBillingRow,
  year: number,
  month: number,
  computed: ComputedBill,
  sequenceNumber: number,
  transaction: import('sequelize').Transaction,
): Promise<{ id: number; billCode: string }> => {
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const billCode = generateBusinessCode('BIL');

    try {
      const created = (await Bill.create(
        {
          billCode,
          contractId: contract.contractId,
          landlordId: contract.landlordId,
          billType: 'monthly',
          month,
          year,
          periodStart: computed.periodStart,
          periodEnd: computed.periodEnd,
          roomAmount: formatMoney(computed.roomAmount),
          serviceAmount: formatMoney(computed.serviceAmount),
          otherAmount: formatMoney(computed.otherAmount),
          discountAmount: formatMoney(computed.discountAmount),
          lateFee: formatMoney(computed.lateFee),
          totalAmount: formatMoney(computed.totalAmount),
          paidAmount: '0.00',
          status: 'draft',
          sequenceNumber,
          dueDate: computed.dueDate,
          issuedAt: null,
          paidAt: null,
          note: null,
        },
        { transaction },
      )) as unknown as { id: number };

      await BillDetail.bulkCreate(
        computed.details.map((detail) => ({ ...detail, billId: created.id })),
        { transaction },
      );

      if (computed.usageIds.length > 0) {
        const [affected] = await ElectricWaterUsage.update(
          { billId: created.id },
          {
            where: { id: computed.usageIds, billId: null },
            transaction,
          },
        );

        if (affected !== computed.usageIds.length) {
          throw appError('METER_READING_LOCKED');
        }
      }

      return { id: created.id, billCode };
    } catch (error) {
      lastError = error;

      if (error instanceof UniqueConstraintError) {
        const fingerprint = JSON.stringify(error.fields ?? {}).toLowerCase();

        if (fingerprint.includes('billcode')) {
          continue;
        }
      }

      throw error;
    }
  }

  if (lastError instanceof UniqueConstraintError) {
    throw mapUniqueConstraintError(lastError);
  }

  throw appError('BILL_CODE_TAKEN');
};

const processContract = async (
  contract: repository.ContractBillingRow,
  year: number,
  month: number,
  transaction: import('sequelize').Transaction,
  persist: boolean,
): Promise<ProcessResult> => {
  const locked = (await Contract.findByPk(contract.contractId, {
    attributes: [
      'id',
      'status',
      'startDate',
      'endDate',
      'terminatedAt',
      'monthlyRent',
      'paymentCycle',
      'paymentDueDay',
    ],
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as {
    id: number;
    status: string;
    startDate: string;
    endDate: string | null;
    terminatedAt: Date | null;
    monthlyRent: string;
    paymentCycle: number;
    paymentDueDay: number;
  } | null;

  if (locked === null || !BILLABLE_CONTRACT_STATUSES.has(locked.status)) {
    return { status: 'no_period' };
  }

  const lockedContract: repository.ContractBillingRow = {
    ...contract,
    startDate: locked.startDate,
    endDate: locked.endDate,
    terminatedAt: locked.terminatedAt,
    monthlyRent: locked.monthlyRent,
    paymentCycle: locked.paymentCycle,
    paymentDueDay: locked.paymentDueDay,
  };

  const paymentCycle = Math.min(12, Math.max(1, Math.trunc(Number(locked.paymentCycle) || 1)));
  const targetIndex = monthIndex(year, month);
  const startIndex = dateOnlyMonthIndex(lockedContract.startDate);
  if (targetIndex < startIndex) {
    return { status: 'no_period' };
  }

  const contractEnd = contractEndDate(lockedContract);
  const contractEndMonthIndex = contractEnd !== null ? dateOnlyMonthIndex(contractEnd) : null;
  if (contractEndMonthIndex !== null && targetIndex > contractEndMonthIndex) {
    return { status: 'no_period' };
  }

  const offset = targetIndex - startIndex;
  const isNaturalCycleEnd = offset % paymentCycle === paymentCycle - 1;
  const isFinalPartialCycleEnd =
    contractEndMonthIndex !== null && targetIndex === contractEndMonthIndex;

  if (!isNaturalCycleEnd && !isFinalPartialCycleEnd) {
    return { status: 'not_cycle_end' };
  }

  const existing = (await Bill.findOne({
    where: {
      contractId: lockedContract.contractId,
      billType: 'monthly',
      year,
      month,
      status: { [Op.ne]: 'canceled' },
    },
    attributes: ['id'],
    transaction,
  })) as unknown as { id: number } | null;

  if (existing !== null) {
    return { status: 'exists' };
  }

  const cycleStartIndex = startIndex + Math.floor(offset / paymentCycle) * paymentCycle;
  const details: BillDetailDraft[] = [];
  const usageIds: number[] = [];
  const missingServices: string[] = [];
  let periodStart = '';
  let periodEnd = '';
  let roomAmount = new Decimal(0);
  let serviceAmount = new Decimal(0);
  let otherAmount = new Decimal(0);
  let discountAmount = new Decimal(0);
  let lateFee = new Decimal(0);

  for (let index = cycleStartIndex; index <= targetIndex; index += 1) {
    const current = monthFromIndex(index);
    const bounds = monthBounds(current.year, current.month);
    const computed = await computeBill(
      lockedContract,
      current.year,
      current.month,
      bounds.periodStart,
      bounds.periodEnd,
      transaction,
    );

    if (computed.status === 'no_period') {
      continue;
    }

    if (computed.status === 'missing') {
      missingServices.push(...computed.missingServices);
      continue;
    }

    if (periodStart === '') {
      periodStart = computed.bill.periodStart;
    }
    periodEnd = computed.bill.periodEnd;
    details.push(...computed.bill.details);
    for (const usageId of computed.bill.usageIds) {
      if (!usageIds.includes(usageId)) {
        usageIds.push(usageId);
      }
    }
    roomAmount = roomAmount.plus(computed.bill.roomAmount);
    serviceAmount = serviceAmount.plus(computed.bill.serviceAmount);
    otherAmount = otherAmount.plus(computed.bill.otherAmount);
    discountAmount = discountAmount.plus(computed.bill.discountAmount);
    lateFee = lateFee.plus(computed.bill.lateFee);
  }

  if (missingServices.length > 0) {
    return { status: 'missing', missingServices: [...new Set(missingServices)] };
  }

  if (periodStart === '') {
    return { status: 'no_period' };
  }

  const bill: ComputedBill = {
    periodStart,
    periodEnd,
    dueDate: dueDateForPeriod(lockedContract.paymentDueDay, year, month),
    roomAmount: round2(roomAmount),
    serviceAmount: round2(serviceAmount),
    otherAmount: round2(otherAmount),
    discountAmount: round2(discountAmount),
    lateFee: round2(lateFee),
    totalAmount: round2(
      roomAmount.plus(serviceAmount).plus(otherAmount).minus(discountAmount).plus(lateFee),
    ),
    details,
    usageIds,
  };

  if (!persist) {
    return { status: 'created', bill: await summaryOf(lockedContract, bill) };
  }

  const sequenceNumber =
    (await repository.maxBillSequence(
      lockedContract.contractId,
      'monthly',
      bill.periodStart,
    )) + 1;
  const created = await insertBill(
    lockedContract,
    year,
    month,
    bill,
    sequenceNumber,
    transaction,
  );

  return {
    status: 'created',
    bill: {
      ...(await summaryOf(lockedContract, bill)),
      billId: created.id,
      billCode: created.billCode,
    },
  };
};

export const generateMonthlyBills = async (
  actorId: number | null,
  houseId: number,
  input: GenerateBillsInput,
  context: RequestContext,
): Promise<GenerateBillsResult> => {
  const { month, year } = input;
  if (isFutureVietnamPeriod(year, month)) {
    throw appError('VALIDATION_ERROR', {
      message: 'Không thể tạo hóa đơn cho tháng trong tương lai.',
    });
  }
  const periodStart = `${year}-${pad(month)}-01`;
  const periodEnd = `${year}-${pad(month)}-${pad(daysInMonth(year, month))}`;
  const dryRun = input.dryRun === true;
  const contracts = await repository.listContractsForBilling(
    houseId,
    periodStart,
    periodEnd,
    input.contractIds,
  );

  const created: GeneratedBill[] = [];
  const skipped: SkippedBill[] = [];

  for (const contract of contracts) {
    try {
      let result: ProcessResult;

      if (dryRun) {
        const transaction = await sequelize.transaction();

        try {
          result = await processContract(
            contract,
            year,
            month,
            transaction,
            false,
          );
        } finally {
          await transaction.rollback();
        }
      } else {
        result = await withTransactionRetry((transaction) =>
          processContract(
            contract,
            year,
            month,
            transaction,
            true,
          ),
        );
      }

      if (result.status === 'created') {
        created.push(result.bill);
      } else if (result.status === 'exists') {
        skipped.push({
          contractId: contract.contractId,
          roomNumber: contract.roomNumber,
          reason: 'exists',
          message: 'Hóa đơn của kỳ này đã tồn tại.',
        });
      } else if (result.status === 'no_period') {
        skipped.push({
          contractId: contract.contractId,
          roomNumber: contract.roomNumber,
          reason: 'no_period',
          message: 'Hợp đồng không có ngày hiệu lực trong kỳ này.',
        });
      } else if (result.status === 'not_cycle_end') {
        skipped.push({
          contractId: contract.contractId,
          roomNumber: contract.roomNumber,
          reason: 'not_cycle_end',
          message: 'Chưa đến kỳ thanh toán theo chu kỳ trả tiền của hợp đồng.',
        });
      } else {
        skipped.push({
          contractId: contract.contractId,
          roomNumber: contract.roomNumber,
          reason: 'missing_meter_reading',
          missingServices: result.missingServices,
          message: 'Thiếu chỉ số điện nước của kỳ này.',
        });
      }
    } catch (error) {
      if (error instanceof AppError) {
        skipped.push({
          contractId: contract.contractId,
          roomNumber: contract.roomNumber,
          reason: 'error',
          message: error.message,
        });
        continue;
      }

      throw error;
    }
  }

  if (!dryRun && created.length > 0) {
    await recordActivity(
      {
        userId: actorId,
        actionType: 'bill.generate',
        entityType: 'house',
        entityId: houseId,
        description: `Tạo ${created.length} hóa đơn tháng ${month}/${year}.`,
        newData: { month, year, billIds: created.map((bill) => bill.billId) },
        context,
      },
    );
  }

  return { dryRun, month, year, created, skipped };
};

const mapBill = (row: repository.BillRow): repository.BillRow => ({
  ...row,
  roomAmount: formatMoney(row.roomAmount),
  serviceAmount: formatMoney(row.serviceAmount),
  otherAmount: formatMoney(row.otherAmount),
  discountAmount: formatMoney(row.discountAmount),
  lateFee: formatMoney(row.lateFee),
  totalAmount: formatMoney(row.totalAmount),
  paidAmount: formatMoney(row.paidAmount),
});

const mapDetail = (row: repository.BillDetailRow): repository.BillDetailRow => ({
  ...row,
  oldValue: row.oldValue === null ? null : formatMoney(row.oldValue),
  newValue: row.newValue === null ? null : formatMoney(row.newValue),
  quantity: formatMoney(row.quantity),
  unitPrice: formatMoney(row.unitPrice),
  subTotal: formatMoney(row.subTotal),
});

const mapUsage = (row: repository.BillUsageRow): repository.BillUsageRow => ({
  ...row,
  oldValue: formatMoney(row.oldValue),
  newValue: formatMoney(row.newValue),
  usageValue: formatMoney(row.usageValue),
});

export const listHouseBills = async (
  houseId: number,
  query: {
    status?: repository.BillRow['status'];
    contractId?: number;
    month?: number;
    year?: number;
    page: number;
    limit: number;
  },
): Promise<{ items: repository.BillRow[]; page: number; limit: number; total: number }> => {
  const { rows, total } = await repository.listBillsForHouse(houseId, {
    status: query.status,
    contractId: query.contractId,
    month: query.month,
    year: query.year,
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });

  return { items: rows.map(mapBill), page: query.page, limit: query.limit, total };
};

export const listAdminBills = async (query: {
  status?: repository.BillRow['status'];
  contractId?: number;
  month?: number;
  year?: number;
  houseId?: number;
  page: number;
  limit: number;
}): Promise<{ items: repository.BillRow[]; page: number; limit: number; total: number }> => {
  const { rows, total } = await repository.listBillsForAdmin({
    status: query.status,
    contractId: query.contractId,
    month: query.month,
    year: query.year,
    houseId: query.houseId,
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });

  return { items: rows.map(mapBill), page: query.page, limit: query.limit, total };
};

export const listMyBills = async (
  userId: number,
  query: { status?: repository.BillRow['status']; page: number; limit: number },
): Promise<{ items: repository.BillRow[]; page: number; limit: number; total: number }> => {
  const { rows, total } = await repository.listBillsForTenant(userId, {
    status: query.status,
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });

  return { items: rows.map(mapBill), page: query.page, limit: query.limit, total };
};

export interface BillViewer {
  userId: number;
  canManage: boolean;
}

interface BillPaymentInstruction {
  method: 'bank_transfer';
  amount: string;
  transferContent: string;
  bankName: string;
  bankBin: string;
  accountNumber: string;
  accountHolder: string;
  qrImageUrl: string;
}

const readPlainAccountNumber = (stored: string): string =>
  bankAccountCipher.isEncrypted(stored) ? bankAccountCipher.decrypt(stored) : stored;

const buildBillPaymentInstruction = async (
  bill: repository.BillRow,
  viewer?: BillViewer,
): Promise<BillPaymentInstruction | null> => {
  if (viewer === undefined || viewer.canManage === true) {
    return null;
  }

  if (viewer.userId !== bill.tenantId) {
    return null;
  }

  if (bill.status !== 'unpaid' && bill.status !== 'partial' && bill.status !== 'overdue') {
    return null;
  }

  const remaining = toMoney(bill.totalAmount).minus(toMoney(bill.paidAmount));

  if (remaining.lte(0)) {
    return null;
  }

  const target = await repository.findBillPaymentAccount(bill.id);

  if (
    target === null ||
    target.defaultBankAccountId === null ||
    target.allowDirectPayment !== true
  ) {
    return null;
  }

  const account = (await BankAccount.findByPk(target.defaultBankAccountId, {
    attributes: ['id', 'bankName', 'bankBin', 'accountNumber', 'accountHolder'],
  })) as unknown as {
    bankName: string;
    bankBin: string | null;
    accountNumber: string;
    accountHolder: string;
  } | null;

  if (account === null) {
    return null;
  }

  const accountNumber = readPlainAccountNumber(account.accountNumber);
  const amount = formatMoney(remaining.toFixed(2));
  const transferContent = `TT ${bill.billCode}`;

  return {
    method: 'bank_transfer',
    amount,
    transferContent,
    bankName: account.bankName,
    bankBin: account.bankBin ?? '',
    accountNumber,
    accountHolder: account.accountHolder,
    qrImageUrl: buildVietQrImageUrl({
      bankBin: account.bankBin,
      bankName: account.bankName,
      accountNumber,
      accountName: account.accountHolder,
      amount,
      addInfo: transferContent,
    }),
  };
};

export const getBill = async (
  billId: number,
  viewer?: BillViewer,
): Promise<{
  bill: repository.BillRow;
  details: repository.BillDetailRow[];
  usage: repository.BillUsageRow[];
  paymentInstruction: BillPaymentInstruction | null;
}> => {
  const bill = await repository.findBillRow(billId);

  if (bill === null) {
    throw appError('BILL_NOT_FOUND');
  }

  if (
    viewer !== undefined &&
    bill.status === 'draft' &&
    viewer.canManage !== true &&
    bill.landlordId !== viewer.userId
  ) {
    throw appError('BILL_NOT_FOUND');
  }

  const [details, usage, paymentInstruction] = await Promise.all([
    repository.listBillDetails(billId),
    repository.listBillUsage(billId),
    buildBillPaymentInstruction(bill, viewer),
  ]);

  return {
    bill: mapBill(bill),
    details: details.map(mapDetail),
    usage: usage.map(mapUsage),
    paymentInstruction,
  };
};

export interface UpdateBillInput {
  otherAmount?: string;
  discountAmount?: string;
  dueDate?: string;
  note?: string | null;
}

export const updateBill = async (
  actorId: number,
  billId: number,
  input: UpdateBillInput,
  context: RequestContext,
): Promise<void> => {
  await withTransactionRetry(async (transaction) => {
    const bill = (await Bill.findByPk(billId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as {
      id: number;
      status: string;
      roomAmount: string;
      serviceAmount: string;
      otherAmount: string;
      discountAmount: string;
      lateFee: string;
      totalAmount: string;
      dueDate: string;
      note: string | null;
    } | null;

    if (bill === null) {
      throw appError('BILL_NOT_FOUND');
    }

    if (bill.status !== 'draft') {
      throw appError('BILL_NOT_EDITABLE');
    }

    const otherAmount = toMoney(input.otherAmount ?? bill.otherAmount);
    const discountAmount = toMoney(input.discountAmount ?? bill.discountAmount);

    if (otherAmount.isNegative() || discountAmount.isNegative()) {
      throw appError('BILL_AMOUNT_INVALID');
    }

    const totalAmount = round2(
      toMoney(bill.roomAmount)
        .plus(bill.serviceAmount)
        .plus(otherAmount)
        .minus(discountAmount)
        .plus(bill.lateFee),
    );

    if (totalAmount.isNegative()) {
      throw appError('BILL_AMOUNT_INVALID');
    }

    const note = input.note === undefined ? bill.note : input.note;
    const dueDate = input.dueDate ?? bill.dueDate;

    await Bill.update(
      {
        otherAmount: formatMoney(otherAmount),
        discountAmount: formatMoney(discountAmount),
        totalAmount: formatMoney(totalAmount),
        dueDate,
        note,
      },
      { where: { id: billId }, transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'bill.update',
        entityType: 'bill',
        entityId: billId,
        description: 'Cập nhật hóa đơn nháp.',
        oldData: {
          otherAmount: bill.otherAmount,
          discountAmount: bill.discountAmount,
          totalAmount: bill.totalAmount,
          dueDate: bill.dueDate,
          note: bill.note,
        },
        newData: {
          otherAmount: formatMoney(otherAmount),
          discountAmount: formatMoney(discountAmount),
          totalAmount: formatMoney(totalAmount),
          dueDate,
          note,
        },
        context,
      },
      { transaction },
    );
  });
};

export const issueBill = async (
  actorId: number,
  billId: number,
  context: RequestContext,
): Promise<void> => {
  await withTransactionRetry(async (transaction) => {
    const bill = (await Bill.findByPk(billId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as {
      id: number;
      billCode: string;
      contractId: number;
      status: string;
      totalAmount: string;
    } | null;

    if (bill === null) {
      throw appError('BILL_NOT_FOUND');
    }

    if (bill.status !== 'draft') {
      throw appError('BILL_INVALID_STATE');
    }

    const [affected] = await Bill.update(
      { status: 'unpaid', issuedAt: new Date() },
      { where: { id: billId, status: 'draft' }, transaction },
    );

    if (affected !== 1) {
      throw appError('BILL_INVALID_STATE');
    }

    const contract = (await Contract.findByPk(bill.contractId, {
      attributes: ['id', 'tenantId'],
      transaction,
    })) as unknown as { id: number; tenantId: number } | null;

    if (contract !== null) {
      await notify(
        contract.tenantId,
        'bill',
        'Hóa đơn mới',
        `Hóa đơn ${bill.billCode} với tổng tiền ${formatVnd(bill.totalAmount)} đã được phát hành.`,
        'bill',
        billId,
        ['in_app'],
        { transaction },
      );
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'bill.issue',
        entityType: 'bill',
        entityId: billId,
        description: 'Phát hành hóa đơn.',
        oldData: { status: bill.status },
        newData: { status: 'unpaid' },
        context,
      },
      { transaction },
    );
  });
};

export const issueHouseBills = async (
  actorId: number,
  houseId: number,
  billIds: number[],
  context: RequestContext,
): Promise<{ issued: number[]; skipped: { billId: number; reason: string }[] }> => {
  const issued: number[] = [];
  const skipped: { billId: number; reason: string }[] = [];

  for (const billId of billIds) {
    const row = await repository.findBillRow(billId);

    if (row === null || row.houseId !== houseId) {
      skipped.push({ billId, reason: 'not_found' });
      continue;
    }

    try {
      await issueBill(actorId, billId, context);
      issued.push(billId);
    } catch (error) {
      if (error instanceof AppError) {
        skipped.push({ billId, reason: error.code ?? 'invalid_state' });
        continue;
      }

      throw error;
    }
  }

  return { issued, skipped };
};

export const cancelBill = async (
  actorId: number,
  billId: number,
  reason: string | undefined,
  context: RequestContext,
): Promise<void> => {
  await withTransactionRetry(async (transaction) => {
    const bill = (await Bill.findByPk(billId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as {
      id: number;
      billCode: string;
      contractId: number;
      status: string;
      paidAmount: string;
      totalAmount: string;
      note: string | null;
    } | null;

    if (bill === null) {
      throw appError('BILL_NOT_FOUND');
    }

    if (bill.status === 'canceled') {
      throw appError('BILL_CANCELED');
    }

    if (toMoney(bill.paidAmount).greaterThan(0)) {
      throw appError('BILL_HAS_PAYMENTS');
    }

    const pendingPayments = await sequelize.query<{ total: number | string }>(
      `SELECT COUNT(DISTINCT p.id) AS total
         FROM payments p
         LEFT JOIN payment_allocations pa
           ON pa.paymentId = p.id AND pa.billId = :billId
        WHERE p.status IN ('pending', 'awaiting_confirmation')
          AND (p.billId = :billId OR pa.id IS NOT NULL)`,
      {
        replacements: { billId },
        type: QueryTypes.SELECT,
        transaction,
      },
    );

    if (Number(pendingPayments[0]?.total ?? 0) > 0) {
      throw appError('BILL_HAS_PENDING_PAYMENTS');
    }

    if (bill.status !== 'draft' && bill.status !== 'unpaid') {
      throw appError('BILL_INVALID_STATE');
    }

    const trimmedReason = reason?.trim() ?? '';
    const note =
      bill.note === null || bill.note.trim() === ''
        ? trimmedReason === ''
          ? null
          : trimmedReason
        : trimmedReason === ''
          ? bill.note
          : `${bill.note} | Hủy: ${trimmedReason}`;

    const [affected] = await Bill.update(
      { status: 'canceled', note },
      {
        where: { id: billId, status: bill.status },
        transaction,
      },
    );

    if (affected !== 1) {
      throw appError('BILL_INVALID_STATE');
    }

    await ElectricWaterUsage.update(
      { billId: null },
      { where: { billId }, transaction },
    );

    const contract = (await Contract.findByPk(bill.contractId, {
      attributes: ['id', 'tenantId'],
      transaction,
    })) as unknown as { id: number; tenantId: number } | null;

    if (contract !== null) {
      await notify(
        contract.tenantId,
        'bill',
        'Hóa đơn đã bị hủy',
        `Hóa đơn ${bill.billCode} đã bị hủy.` +
          (reason !== undefined && reason.trim() !== '' ? ` Lý do: ${reason}` : ''),
        'bill',
        billId,
        ['in_app'],
        { transaction },
      );
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'bill.cancel',
        entityType: 'bill',
        entityId: billId,
        description: 'Hủy hóa đơn.',
        oldData: { status: bill.status, paidAmount: bill.paidAmount },
        newData: { status: 'canceled', reason: reason ?? null },
        context,
      },
      { transaction },
    );
  });
};

export interface AdhocBillItemInput {
  itemType: BillDetailItemType;
  serviceId?: number | null;
  description: string;
  oldValue?: string | null;
  newValue?: string | null;
  quantity?: string;
  unit?: string | null;
  unitPrice: string;
}

export interface CreateAdhocBillInput {
  items: AdhocBillItemInput[];
  periodStart?: string | null;
  periodEnd?: string | null;
  month?: number;
  year?: number;
  dueDate?: string | null;
  note?: string | null;
  issue?: boolean;
}

const ALLOWED_ADHOC_CONTRACT_STATUSES = new Set([
  'active',
  'finished',
  'liquidated',
  'terminated',
]);

export const createAdhocBill = async (
  actorId: number,
  contractId: number,
  input: CreateAdhocBillInput,
  context: RequestContext,
  existingTransaction?: Transaction,
): Promise<number> => {
  const today = todayInVietnam();
  const periodStart = input.periodStart ?? today;
  const periodEnd = input.periodEnd ?? periodStart;

  if (periodEnd < periodStart) {
    throw appError('BILL_PERIOD_INVALID');
  }

  const month = input.month ?? Number(periodStart.slice(5, 7));
  const year = input.year ?? Number(periodStart.slice(0, 4));
  if (isFutureVietnamPeriod(year, month)) {
    throw appError('VALIDATION_ERROR', {
      message: 'Không thể tạo hóa đơn cho kỳ trong tương lai.',
    });
  }
  const dueDate = input.dueDate ?? periodEnd;
  const issue = input.issue !== false;

  if (dueDate < periodStart) {
    throw appError('BILL_PERIOD_INVALID', {
      message: 'Hạn thanh toán không được trước ngày bắt đầu kỳ hóa đơn.',
    });
  }

  const run = async (transaction: Transaction): Promise<number> => {
    const contract = (await Contract.findByPk(contractId, {
      attributes: ['id', 'roomId', 'landlordId', 'tenantId', 'status'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as {
      id: number;
      roomId: number;
      landlordId: number;
      tenantId: number;
      status: string;
    } | null;

    if (contract === null) {
      throw appError('CONTRACT_NOT_FOUND');
    }

    if (!ALLOWED_ADHOC_CONTRACT_STATUSES.has(contract.status)) {
      throw appError('BILL_CONTRACT_NOT_ACTIVE');
    }

    const room = (await Room.findByPk(contract.roomId, {
      attributes: ['id', 'houseId'],
      transaction,
    })) as unknown as { id: number; houseId: number } | null;

    if (room === null) {
      throw appError('ROOM_NOT_FOUND');
    }

    const details: BillDetailDraft[] = [];
    let roomAmount = new Decimal(0);
    let serviceAmount = new Decimal(0);
    let otherAmount = new Decimal(0);
    let discountAmount = new Decimal(0);

    for (const item of input.items) {
      if (item.serviceId !== undefined && item.serviceId !== null) {
        const service = (await Service.findByPk(item.serviceId, {
          attributes: ['id', 'houseId'],
          transaction,
        })) as unknown as { id: number; houseId: number } | null;

        if (service === null || service.houseId !== room.houseId) {
          throw appError('SERVICE_NOT_FOUND');
        }
      }

      const quantity = toMoney(item.quantity ?? '1');
      const unitPrice = toMoney(item.unitPrice);
      const magnitude = round2(quantity.mul(unitPrice));
      const isDiscount = item.itemType === 'discount';
      const subTotal = isDiscount ? magnitude.negated() : magnitude;

      if (item.itemType === 'room' || item.itemType === 'prorate') {
        roomAmount = roomAmount.plus(magnitude);
      } else if (item.itemType === 'service') {
        serviceAmount = serviceAmount.plus(magnitude);
      } else if (isDiscount) {
        discountAmount = discountAmount.plus(magnitude);
      } else {
        otherAmount = otherAmount.plus(magnitude);
      }

      details.push({
        itemType: item.itemType,
        serviceId: item.serviceId ?? null,
        description: item.description,
        oldValue: item.oldValue ?? null,
        newValue: item.newValue ?? null,
        quantity: formatMoney(quantity),
        unit: item.unit ?? null,
        unitPrice: formatMoney(unitPrice),
        subTotal: formatMoney(subTotal),
      });
    }

    const totalAmount = round2(
      roomAmount.plus(serviceAmount).plus(otherAmount).minus(discountAmount),
    );

    if (totalAmount.isNegative()) {
      throw appError('BILL_AMOUNT_INVALID');
    }

    const sequenceNumber =
      (await repository.maxBillSequence(contractId, 'adhoc', periodStart)) + 1;
    const billCode = generateBusinessCode('BIL');

    let createdId: number;

    try {
      const created = (await Bill.create(
        {
          billCode,
          contractId,
          landlordId: contract.landlordId,
          billType: 'adhoc',
          month,
          year,
          periodStart,
          periodEnd,
          roomAmount: formatMoney(roomAmount),
          serviceAmount: formatMoney(serviceAmount),
          otherAmount: formatMoney(otherAmount),
          discountAmount: formatMoney(discountAmount),
          lateFee: '0.00',
          totalAmount: formatMoney(totalAmount),
          paidAmount: '0.00',
          status: issue ? 'unpaid' : 'draft',
          sequenceNumber,
          dueDate,
          issuedAt: issue ? new Date() : null,
          paidAt: null,
          note: input.note ?? null,
        },
        { transaction },
      )) as unknown as { id: number };

      createdId = created.id;

      await BillDetail.bulkCreate(
        details.map((detail) => ({ ...detail, billId: createdId })),
        { transaction },
      );
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw mapUniqueConstraintError(error);
      }

      throw error;
    }

    if (issue) {
      await notify(
        contract.tenantId,
        'bill',
        'Hóa đơn mới',
        `Hóa đơn ${billCode} với tổng tiền ${formatVnd(totalAmount)} đã được phát hành.`,
        'bill',
        createdId,
        ['in_app'],
        { transaction },
      );
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'bill.create_adhoc',
        entityType: 'bill',
        entityId: createdId,
        description: 'Tạo hóa đơn phát sinh.',
        newData: { billCode, totalAmount: formatMoney(totalAmount), sequenceNumber },
        context,
      },
      { transaction },
    );

    return createdId;
  };

  return existingTransaction !== undefined
    ? run(existingTransaction)
    : withTransactionRetry(run);
};

