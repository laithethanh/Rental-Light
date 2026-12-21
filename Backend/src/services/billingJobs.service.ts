import Decimal from 'decimal.js';
import { Op } from 'sequelize';
import { AppSetting, Bill, Contract } from '../models';
import * as repository from '../repositories/billing.repository';
import { getVietnamTimeParts } from '../utils/dateTime';
import { logger } from '../utils/logger';
import { formatMoney, formatVnd, toMoney } from '../utils/money';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { generateMonthlyBills } from './bill.service';
import { notify } from './notification.service';

const DAY_MS = 24 * 60 * 60 * 1000;

const round2 = (value: Decimal): Decimal =>
  value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

const pad = (value: number): string => String(value).padStart(2, '0');

const parseDateOnly = (value: string): Date => new Date(`${value}T00:00:00Z`);

const toDateOnly = (value: Date): string => value.toISOString().slice(0, 10);

const addDays = (value: string, days: number): string =>
  toDateOnly(new Date(parseDateOnly(value).getTime() + days * DAY_MS));

const todayInVietnam = (now: Date): string => {
  const { year, month, day } = getVietnamTimeParts(now);
  return `${year}-${pad(month)}-${pad(day)}`;
};

const notifyTenant = async (
  billId: number,
  title: string,
  message: string,
  options: { transaction: import('sequelize').Transaction; dedupePerDay?: boolean },
): Promise<number> => {
  const bill = (await Bill.findByPk(billId, {
    attributes: ['id', 'contractId'],
    transaction: options.transaction,
  })) as unknown as { id: number; contractId: number } | null;

  if (bill === null) {
    return 0;
  }

  const contract = (await Contract.findByPk(bill.contractId, {
    attributes: ['id', 'tenantId'],
    transaction: options.transaction,
  })) as unknown as { id: number; tenantId: number } | null;

  if (contract === null) {
    return 0;
  }

  const created = await notify(
    contract.tenantId,
    'bill',
    title,
    message,
    'bill',
    billId,
    ['in_app', 'push'],
    options,
  );

  return created === null ? 0 : 1;
};

export const markOverdueBills = async (now = new Date()): Promise<number> => {
  const settings = (await AppSetting.findByPk(1, {
    attributes: ['lateFeePercent', 'lateFeeGraceDays'],
  })) as unknown as { lateFeePercent: string; lateFeeGraceDays: number } | null;

  const lateFeePercent = toMoney(settings?.lateFeePercent ?? '0');
  const graceDays = Math.max(0, Number(settings?.lateFeeGraceDays ?? 0));
  const today = todayInVietnam(now);
  const dueBefore = addDays(today, -graceDays);

  let updated = 0;
  let lastId = 0;

  for (;;) {
    const candidates = (await Bill.findAll({
      where: {
        status: { [Op.in]: ['unpaid', 'partial'] },
        dueDate: { [Op.lt]: dueBefore },
        id: { [Op.gt]: lastId },
      },
      attributes: ['id'],
      order: [['id', 'ASC']],
      limit: 500,
    })) as unknown as { id: number }[];

    if (candidates.length === 0) {
      break;
    }

    lastId = candidates[candidates.length - 1].id;

    for (const candidate of candidates) {
      try {
        const changed = await withTransactionRetry(async (transaction) => {
          const bill = (await Bill.findByPk(candidate.id, {
            transaction,
            lock: transaction.LOCK.UPDATE,
          })) as unknown as {
            id: number;
            dueDate: string;
            status: string;
            totalAmount: string;
            paidAmount: string;
            lateFee: string;
          } | null;

          if (
            bill === null ||
            (bill.status !== 'unpaid' && bill.status !== 'partial') ||
            !toMoney(bill.lateFee).isZero()
          ) {
            return false;
          }

          if (addDays(bill.dueDate, graceDays) >= today) {
            return false;
          }

          const outstandingAmount = toMoney(bill.totalAmount).minus(bill.paidAmount);
          const base = outstandingAmount.isNegative() ? new Decimal(0) : outstandingAmount;
          const lateFee = round2(base.mul(lateFeePercent).div(100));
          const totalAmount = round2(toMoney(bill.totalAmount).plus(lateFee));

          const [affected] = await Bill.update(
            {
              status: 'overdue',
              lateFee: formatMoney(lateFee),
              totalAmount: formatMoney(totalAmount),
            },
            {
              where: {
                id: bill.id,
                status: bill.status,
                lateFee: '0.00',
              },
              transaction,
            },
          );

          if (affected !== 1) {
            return false;
          }

          await notifyTenant(
            bill.id,
            'Hóa đơn quá hạn',
            `Hóa đơn đã quá hạn thanh toán và được cộng phí trễ hạn ${formatVnd(lateFee)}.`,
            { transaction },
          );

          await recordActivity(
            {
              userId: null,
              actionType: 'bill.overdue',
              entityType: 'bill',
              entityId: bill.id,
              description: 'Tự động chuyển hóa đơn sang quá hạn.',
              oldData: { status: bill.status, lateFee: bill.lateFee },
              newData: { status: 'overdue', lateFee: formatMoney(lateFee) },
              context: { ipAddress: null, userAgent: null },
            },
            { transaction },
          );

          return true;
        });

        if (changed) {
          updated += 1;
        }
      } catch {
        logger.error('bill_overdue_failed', {
          operation: 'mark_overdue_bills',
          reason: 'item_error',
        });
      }
    }
  }

  return updated;
};

export const sendBillReminders = async (now = new Date()): Promise<number> => {
  const today = todayInVietnam(now);
  const from = addDays(today, -90);
  const to = addDays(today, 3);

  let sent = 0;
  let lastId = 0;

  for (;;) {
    const candidates = (await Bill.findAll({
      where: {
        status: { [Op.in]: ['unpaid', 'partial', 'overdue'] },
        dueDate: { [Op.between]: [from, to] },
        id: { [Op.gt]: lastId },
      },
      attributes: ['id'],
      order: [['id', 'ASC']],
      limit: 500,
    })) as unknown as { id: number }[];

    if (candidates.length === 0) {
      break;
    }

    lastId = candidates[candidates.length - 1].id;

    for (const candidate of candidates) {
      try {
        const created = await withTransactionRetry(async (transaction) => {
          const bill = (await Bill.findByPk(candidate.id, {
            attributes: ['id', 'billCode', 'dueDate', 'status'],
            transaction,
            lock: transaction.LOCK.UPDATE,
          })) as unknown as {
            id: number;
            billCode: string;
            dueDate: string;
            status: string;
          } | null;

          if (
            bill === null ||
            (bill.status !== 'unpaid' && bill.status !== 'partial' && bill.status !== 'overdue')
          ) {
            return 0;
          }

          const daysUntilDue = Math.round(
            (parseDateOnly(bill.dueDate).getTime() - parseDateOnly(today).getTime()) / DAY_MS,
          );

          if (daysUntilDue > 3) {
            return 0;
          }

          const content =
            daysUntilDue > 0
              ? {
                  title: 'Hóa đơn sắp đến hạn',
                  message: `Hóa đơn ${bill.billCode} sẽ đến hạn vào ${bill.dueDate}.`,
                }
              : daysUntilDue === 0
                ? {
                    title: 'Hóa đơn đến hạn hôm nay',
                    message: `Hóa đơn ${bill.billCode} đến hạn thanh toán hôm nay.`,
                  }
                : {
                    title: 'Hóa đơn quá hạn',
                    message: `Hóa đơn ${bill.billCode} đã quá hạn thanh toán. Vui lòng thanh toán sớm.`,
                  };

          return notifyTenant(bill.id, content.title, content.message, {
            transaction,
            dedupePerDay: true,
          });
        });

        sent += created;
      } catch {
        logger.error('bill_reminder_failed', {
          operation: 'bill_reminders',
          reason: 'item_error',
        });
      }
    }
  }

  return sent;
};

export const runMonthlyBillGeneration = async (now = new Date()): Promise<number> => {
  const { year, month } = getVietnamTimeParts(now);

  const previousMonth = month === 1 ? 12 : month - 1;
  const previousYear = month === 1 ? year - 1 : year;
  const periodStart = `${previousYear}-${pad(previousMonth)}-01`;
  const periodEnd = `${previousYear}-${pad(previousMonth)}-${pad(
    new Date(Date.UTC(previousYear, previousMonth, 0)).getUTCDate(),
  )}`;

  const houseIds = await repository.listHouseIdsForBillingPeriod(periodStart, periodEnd);
  let created = 0;

  for (const houseId of houseIds) {
    try {
      const result = await generateMonthlyBills(
        null,
        houseId,
        { month: previousMonth, year: previousYear },
        { ipAddress: null, userAgent: null },
      );
      created += result.created.length;
    } catch {
      logger.error('monthly_bill_generation_failed', {
        operation: 'generate_monthly_bills',
        reason: 'house_error',
      });
    }
  }

  return created;
};

type JobRunner = () => void;

const timers: NodeJS.Timeout[] = [];

const scheduleDaily = (
  hour: number,
  minute: number,
  run: () => void,
): NodeJS.Timeout => {
  let lastRunKey: string | null = null;

  const timer = setInterval(() => {
    const now = new Date();
    const parts = getVietnamTimeParts(now);

    if (parts.hour !== hour || parts.minute !== minute) {
      return;
    }

    const runKey = `${parts.year}-${parts.month}-${parts.day}-${hour}-${minute}`;

    if (lastRunKey === runKey) {
      return;
    }

    lastRunKey = runKey;
    run();
  }, 60_000);

  timer.unref();

  return timer;
};

const safeRun = (label: string, job: () => Promise<unknown>): JobRunner => () => {
  void job().catch(() => {
    logger.error('billing_job_failed', { operation: label, reason: 'job_error' });
  });
};

export const startBillingJobs = (): void => {
  if (timers.length > 0) {
    return;
  }

  timers.push(scheduleDaily(0, 10, safeRun('mark_overdue_bills', () => markOverdueBills())));
  timers.push(scheduleDaily(8, 0, safeRun('bill_reminders', () => sendBillReminders())));
  timers.push(
    scheduleDaily(0, 30, safeRun('generate_monthly_bills', () => runMonthlyBillGeneration())),
  );
};

export const stopBillingJobs = (): void => {
  while (timers.length > 0) {
    const timer = timers.pop();

    if (timer !== undefined) {
      clearInterval(timer);
    }
  }
};
