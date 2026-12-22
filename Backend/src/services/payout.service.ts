import Decimal from 'decimal.js';
import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import {
  AppSetting,
  BankAccount,
  LandlordPayout,
  LandlordProfile,
  PayoutItem,
  PayoutRecoveryItem,
  PayoutRefundRecovery,
  type AppSettingAttributes,
  type AppSettingCreationAttributes,
  type BankAccountAttributes,
  type BankAccountCreationAttributes,
  type LandlordPayoutAttributes,
  type LandlordPayoutCreationAttributes,
  type LandlordProfileAttributes,
  type LandlordProfileCreationAttributes,
  type PayoutItemAttributes,
  type PayoutItemCreationAttributes,
  type PayoutRecoveryItemAttributes,
  type PayoutRecoveryItemCreationAttributes,
  type PayoutRecoveryStatus,
  type PayoutRefundRecoveryAttributes,
  type PayoutRefundRecoveryCreationAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';
import { bankAccountCipher } from '../config/fieldEncryption';
import * as repository from '../repositories/finance.repository';
import { appError, AppError } from '../utils/AppError';
import { generateBusinessCode } from '../utils/businessCode';
import {
  getPreviousVietnamWeekRange,
  toVietnamDateOnly,
} from '../utils/dateTime';
import { normalizeIdempotencyKey } from '../utils/idempotency';
import { formatMoney, formatVnd, toMoney } from '../utils/money';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import {
  serializeLandlordPayout,
  serializePayoutItem,
  serializePayoutRecovery,
  serializePayoutRecoveryItem,
} from './financeView.service';
import { notify } from './notification.service';
import type { RequestContext } from './session.service';
import type {
  CreateLandlordPayoutInput,
  ListLandlordPayoutsQuery,
  ListMyPayoutRecoveriesQuery,
  ListMyPayoutsQuery,
  ListPayoutRecoveriesQuery,
  UpdateLandlordPayoutStatusInput,
  UpdatePayoutRecoveryStatusInput,
} from '../validators/finance.validator';

type AppSettingInstance = ModelInstance<
  AppSettingAttributes,
  AppSettingCreationAttributes
>;
type BankAccountInstance = ModelInstance<
  BankAccountAttributes,
  BankAccountCreationAttributes
>;
type LandlordPayoutInstance = ModelInstance<
  LandlordPayoutAttributes,
  LandlordPayoutCreationAttributes
>;
type LandlordProfileInstance = ModelInstance<
  LandlordProfileAttributes,
  LandlordProfileCreationAttributes
>;
type PayoutItemInstance = ModelInstance<
  PayoutItemAttributes,
  PayoutItemCreationAttributes
>;
type PayoutRecoveryItemInstance = ModelInstance<
  PayoutRecoveryItemAttributes,
  PayoutRecoveryItemCreationAttributes
>;
type PayoutRefundRecoveryInstance = ModelInstance<
  PayoutRefundRecoveryAttributes,
  PayoutRefundRecoveryCreationAttributes
>;

interface CreatePayoutOptions {
  landlordId: number;
  cutoff: Date | null;
  periodStart?: string;
  periodEnd?: string;
  requestedBy: number | null;
  idempotencyKey: string;
  note: string | null;
  context?: RequestContext;
}

interface PayoutCreationResult {
  payoutId: number;
  created: boolean;
}

const readPlainAccountNumber = (stored: string): string =>
  bankAccountCipher.isEncrypted(stored) ? bankAccountCipher.decrypt(stored) : stored;

const resolveCommissionPercent = async (
  landlordId: number,
  transaction: Transaction,
): Promise<Decimal> => {
  const profile = (await LandlordProfile.findOne({
    where: { userId: landlordId },
    attributes: ['userId', 'commissionPercent'],
    transaction,
  })) as LandlordProfileInstance | null;

  if (profile?.commissionPercent !== null && profile?.commissionPercent !== undefined) {
    return toMoney(profile.commissionPercent);
  }

  const setting = (await AppSetting.findOne({
    attributes: ['defaultCommissionPercent'],
    transaction,
  })) as AppSettingInstance | null;

  return toMoney(setting?.defaultCommissionPercent ?? 0);
};

const findPayoutBankAccount = async (
  landlordId: number,
  transaction: Transaction,
): Promise<BankAccountInstance> => {
  const account = (await BankAccount.findOne({
    where: { ownerType: 'landlord', userId: landlordId, isActive: true },
    order: [
      ['isDefault', 'DESC'],
      ['id', 'ASC'],
    ],
    transaction,
  })) as BankAccountInstance | null;

  if (account === null) {
    throw appError('LANDLORD_PAYOUT_BANK_ACCOUNT_REQUIRED');
  }

  return account;
};

const buildPayoutDetail = async (payoutId: number) => {
  const row = await repository.findLandlordPayoutRow(payoutId);

  if (row === null) {
    throw appError('LANDLORD_PAYOUT_NOT_FOUND');
  }

  const [items, recoveryItems] = await Promise.all([
    repository.listPayoutItemRows(payoutId),
    repository.listPayoutRecoveryItemRows(payoutId),
  ]);

  return {
    ...serializeLandlordPayout(row),
    items: items.map(serializePayoutItem),
    recoveryItems: recoveryItems.map(serializePayoutRecoveryItem),
  };
};

const replayManualPayout = async (
  existing: LandlordPayoutInstance,
  adminId: number,
  landlordId: number,
) => {
  if (existing.requestedBy !== adminId || existing.landlordId !== landlordId) {
    throw appError('IDEMPOTENCY_KEY_REUSED');
  }

  return { payout: await getLandlordPayoutDetail(existing.id), replayed: true };
};

const createPayoutInTransaction = async (
  options: CreatePayoutOptions,
  transaction: Transaction,
): Promise<PayoutCreationResult> => {
  const payments = await repository.lockEligiblePaymentsForPayout(
    options.landlordId,
    options.cutoff,
    transaction,
  );

  if (payments.length === 0) {
    throw appError('LANDLORD_PAYOUT_NO_ELIGIBLE_PAYMENTS');
  }

  const periodStart =
    options.periodStart ??
    payments.reduce(
      (earliest, payment) =>
        payment.effectiveDate < earliest ? payment.effectiveDate : earliest,
      payments[0]?.effectiveDate ?? toVietnamDateOnly(new Date()),
    );
  const periodEnd = options.periodEnd ?? toVietnamDateOnly(new Date());
  const commissionPercent = await resolveCommissionPercent(
    options.landlordId,
    transaction,
  );
  const commissionPercentText = formatMoney(commissionPercent);

  const itemDrafts = payments.map((payment) => {
    const amount = toMoney(payment.amount);
    const commissionAmount = amount
      .times(commissionPercent)
      .div(100)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    return {
      paymentId: payment.id,
      amount: formatMoney(amount),
      commissionPercent: commissionPercentText,
      commissionAmount: formatMoney(commissionAmount),
      netAmount: formatMoney(amount.minus(commissionAmount)),
    };
  });

  const grossAmount = itemDrafts.reduce(
    (sum, item) => sum.plus(toMoney(item.amount)),
    toMoney(0),
  );
  const commissionAmount = itemDrafts.reduce(
    (sum, item) => sum.plus(toMoney(item.commissionAmount)),
    toMoney(0),
  );
  const availableForRecovery = grossAmount.minus(commissionAmount);

  const recoveries = (await PayoutRefundRecovery.findAll({
    where: { landlordId: options.landlordId, status: 'pending' },
    order: [
      ['createdAt', 'ASC'],
      ['id', 'ASC'],
    ],
    lock: transaction.LOCK.UPDATE,
    transaction,
  })) as unknown as PayoutRefundRecoveryInstance[];

  let remaining = availableForRecovery;
  const recoveryPlans: Array<{
    recovery: PayoutRefundRecoveryInstance;
    deduction: Decimal;
    nextRecovered: Decimal;
    fullyRecovered: boolean;
  }> = [];

  for (const recovery of recoveries) {
    if (!remaining.greaterThan(0)) break;

    const amount = toMoney(recovery.amount);
    const recovered = toMoney(recovery.recoveredAmount);
    const outstanding = amount.minus(recovered);

    if (!outstanding.greaterThan(0)) continue;

    const deduction = Decimal.min(remaining, outstanding);

    if (!deduction.greaterThan(0)) break;

    recoveryPlans.push({
      recovery,
      deduction,
      nextRecovered: recovered.plus(deduction),
      fullyRecovered: recovered.plus(deduction).greaterThanOrEqualTo(amount),
    });
    remaining = remaining.minus(deduction);
  }

  const recoveryDeduction = recoveryPlans.reduce(
    (sum, plan) => sum.plus(plan.deduction),
    toMoney(0),
  );
  const netAmount = availableForRecovery.minus(recoveryDeduction);
  const bankAccount = await findPayoutBankAccount(options.landlordId, transaction);

  const payout = (await LandlordPayout.create(
    {
      payoutCode: generateBusinessCode('POT'),
      landlordId: options.landlordId,
      periodStart,
      periodEnd,
      grossAmount: formatMoney(grossAmount),
      commissionAmount: formatMoney(commissionAmount),
      recoveryDeduction: formatMoney(recoveryDeduction),
      netAmount: formatMoney(netAmount),
      status: 'pending',
      idempotencyKey: options.idempotencyKey,
      receiverBankAccountId: bankAccount.id,
      receiverBankName: bankAccount.bankName,
      receiverBankBin: bankAccount.bankBin,
      receiverAccountNumber: bankAccountCipher.encrypt(
        readPlainAccountNumber(bankAccount.accountNumber),
      ),
      receiverAccountHolder: bankAccount.accountHolder,
      requestedBy: options.requestedBy,
      processedBy: null,
      paidAt: null,
      failedAt: null,
      canceledAt: null,
      note: options.note,
    },
    { transaction },
  )) as unknown as LandlordPayoutInstance;

  await PayoutItem.bulkCreate(
    itemDrafts.map((item) => ({
      ...item,
      payoutId: payout.id,
      releasedAt: null,
    })),
    { transaction },
  );

  if (recoveryPlans.length > 0) {
    await PayoutRecoveryItem.bulkCreate(
      recoveryPlans.map((plan) => ({
        payoutId: payout.id,
        recoveryId: plan.recovery.id,
        amount: formatMoney(plan.deduction),
      })),
      { transaction },
    );

    for (const plan of recoveryPlans) {
      const nextStatus: PayoutRecoveryStatus = plan.fullyRecovered
        ? 'recovered'
        : 'pending';

      await plan.recovery.update(
        {
          recoveredAmount: formatMoney(plan.nextRecovered),
          status: nextStatus,
          processedBy: plan.fullyRecovered ? options.requestedBy : null,
          processedAt: plan.fullyRecovered ? new Date() : null,
        },
        { transaction },
      );
    }
  }

  await notify(
    options.landlordId,
    'payment',
    'Kỳ chi trả mới',
    `Kỳ chi trả ${payout.payoutCode} đã được tạo với số tiền thực nhận ${formatVnd(netAmount)}.`,
    'landlord_payout',
    payout.id,
    ['in_app', 'push'],
    { transaction },
  );

  await recordActivity(
    {
      userId: options.requestedBy,
      actionType: 'landlord_payout.create',
      entityType: 'landlord_payout',
      entityId: payout.id,
      description: `Tạo kỳ chi trả ${payout.payoutCode} cho chủ trọ.`,
      newData: {
        payoutCode: payout.payoutCode,
        landlordId: options.landlordId,
        periodStart,
        periodEnd,
        grossAmount: formatMoney(grossAmount),
        commissionAmount: formatMoney(commissionAmount),
        recoveryDeduction: formatMoney(recoveryDeduction),
        netAmount: formatMoney(netAmount),
        paymentIds: payments.map((payment) => payment.id),
        recoveryIds: recoveryPlans.map((plan) => plan.recovery.id),
      },
      ...(options.context === undefined ? {} : { context: options.context }),
    },
    { transaction },
  );

  return { payoutId: payout.id, created: true };
};

export const getLandlordPayoutDetail = async (payoutId: number) =>
  buildPayoutDetail(payoutId);

export const getMyPayoutDetail = async (landlordId: number, payoutId: number) => {
  const payout = await buildPayoutDetail(payoutId);

  if (payout.landlordId !== landlordId) {
    throw appError('LANDLORD_PAYOUT_NOT_FOUND');
  }

  return payout;
};

export const listLandlordPayouts = async (query: ListLandlordPayoutsQuery) => {
  const filter = {
    page: query.page,
    limit: query.limit,
    ...(query.status === undefined ? {} : { status: query.status }),
    ...(query.landlordId === undefined ? {} : { landlordId: query.landlordId }),
  };
  const [rows, total] = await Promise.all([
    repository.listLandlordPayoutRows(filter),
    repository.countLandlordPayoutRows(filter),
  ]);

  return {
    items: rows.map(serializeLandlordPayout),
    total,
  };
};

export const listMyPayouts = async (
  landlordId: number,
  query: ListMyPayoutsQuery,
) => {
  const filter = {
    page: query.page,
    limit: query.limit,
    landlordId,
    ...(query.status === undefined ? {} : { status: query.status }),
  };
  const [rows, total] = await Promise.all([
    repository.listLandlordPayoutRows(filter),
    repository.countLandlordPayoutRows(filter),
  ]);

  return {
    items: rows.map(serializeLandlordPayout),
    total,
  };
};

export const createLandlordPayout = async (
  adminId: number,
  landlordId: number,
  input: CreateLandlordPayoutInput,
  rawIdempotencyKey: string,
  context: RequestContext,
) => {
  const idempotencyKey = normalizeIdempotencyKey(rawIdempotencyKey);
  const existing = (await LandlordPayout.findOne({
    where: { idempotencyKey },
  })) as LandlordPayoutInstance | null;

  if (existing !== null) {
    return replayManualPayout(existing, adminId, landlordId);
  }

  try {
    const result = await withTransactionRetry((transaction) =>
      createPayoutInTransaction(
        {
          landlordId,
          cutoff: null,
          requestedBy: adminId,
          idempotencyKey,
          note: input.note ?? null,
          context,
        },
        transaction,
      ),
    );

    return {
      payout: await getLandlordPayoutDetail(result.payoutId),
      replayed: false,
    };
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const replay = (await LandlordPayout.findOne({
        where: { idempotencyKey },
      })) as LandlordPayoutInstance | null;

      if (replay !== null) {
        return replayManualPayout(replay, adminId, landlordId);
      }

      throw mapUniqueConstraintError(error);
    }

    throw error;
  }
};

export const runWeeklyPayoutJob = async (now: Date = new Date()) => {
  const range = getPreviousVietnamWeekRange(now);
  const landlordIds = await repository.listLandlordsWithEligiblePayments(
    range.periodCutoff,
  );
  let created = 0;
  let skipped = 0;
  let failed = 0;

  for (const landlordId of landlordIds) {
    const idempotencyKey = `payout-job:${landlordId}:${range.periodStart}:${range.periodEnd}`;
    const existing = (await LandlordPayout.findOne({
      where: { idempotencyKey },
    })) as LandlordPayoutInstance | null;

    if (existing !== null) {
      skipped += 1;
      continue;
    }

    try {
      await withTransactionRetry((transaction) =>
        createPayoutInTransaction(
          {
            landlordId,
            cutoff: range.periodCutoff,
            periodStart: range.periodStart,
            periodEnd: range.periodEnd,
            requestedBy: null,
            idempotencyKey,
            note: null,
          },
          transaction,
        ),
      );
      created += 1;
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        const replay = (await LandlordPayout.findOne({
          where: { idempotencyKey },
        })) as LandlordPayoutInstance | null;

        if (replay !== null) {
          skipped += 1;
          continue;
        }
      }

      if (error instanceof AppError) {
        if (error.code === 'LANDLORD_PAYOUT_NO_ELIGIBLE_PAYMENTS') {
          skipped += 1;
          continue;
        }

        console.error(
          `[payout-job] landlord ${landlordId}: ${error.code} ${error.message}`,
        );
      } else {
        console.error(`[payout-job] landlord ${landlordId} failed`, error);
      }
      failed += 1;
    }
  }

  return {
    periodStart: range.periodStart,
    periodEnd: range.periodEnd,
    landlords: landlordIds.length,
    created,
    skipped,
    failed,
  };
};

const cancelPendingPayout = async (
  payout: LandlordPayoutInstance,
  adminId: number,
  note: string | null,
  context: RequestContext,
  transaction: Transaction,
): Promise<void> => {
  const now = new Date();

  const items = (await PayoutItem.findAll({
    where: { payoutId: payout.id, releasedAt: { [Op.is]: null } },
    order: [['id', 'ASC']],
    lock: transaction.LOCK.UPDATE,
    transaction,
  })) as unknown as PayoutItemInstance[];

  if (items.length > 0) {
    await PayoutItem.update(
      { releasedAt: now },
      {
        where: { payoutId: payout.id, releasedAt: { [Op.is]: null } },
        transaction,
      },
    );
  }

  const recoveryItems = (await PayoutRecoveryItem.findAll({
    where: { payoutId: payout.id },
    order: [['recoveryId', 'ASC']],
    transaction,
  })) as unknown as PayoutRecoveryItemInstance[];

  for (const recoveryItem of recoveryItems) {
    const recovery = (await PayoutRefundRecovery.findByPk(
      recoveryItem.recoveryId,
      {
        transaction,
        lock: transaction.LOCK.UPDATE,
      },
    )) as PayoutRefundRecoveryInstance | null;

    if (recovery === null) continue;

    const nextRecovered = Decimal.max(
      0,
      toMoney(recovery.recoveredAmount).minus(toMoney(recoveryItem.amount)),
    );
    const amount = toMoney(recovery.amount);
    const downgrade =
      recovery.status === 'recovered' && nextRecovered.lessThan(amount);

    await recovery.update(
      {
        recoveredAmount: formatMoney(nextRecovered),
        ...(downgrade
          ? {
              status: 'pending',
              processedBy: null,
              processedAt: null,
            }
          : {}),
      },
      { transaction },
    );
  }

  if (recoveryItems.length > 0) {
    await PayoutRecoveryItem.destroy({
      where: { payoutId: payout.id },
      transaction,
    });
  }

  const [updated] = await LandlordPayout.update(
    {
      status: 'canceled',
      recoveryDeduction: '0.00',
      netAmount: formatMoney(
        toMoney(payout.grossAmount).minus(toMoney(payout.commissionAmount)),
      ),
      processedBy: adminId,
      canceledAt: now,
      note,
    },
    { where: { id: payout.id, status: 'pending' }, transaction },
  );

  if (updated !== 1) {
    throw appError('LANDLORD_PAYOUT_INVALID_STATE');
  }

  await notify(
    payout.landlordId,
    'payment',
    'Kỳ chi trả đã bị hủy',
    `Kỳ chi trả ${payout.payoutCode} đã bị hủy. Các giao dịch sẽ được đưa vào kỳ chi trả tiếp theo.`,
    'landlord_payout',
    payout.id,
    ['in_app', 'push'],
    { transaction },
  );

  await recordActivity(
    {
      userId: adminId,
      actionType: 'landlord_payout.cancel',
      entityType: 'landlord_payout',
      entityId: payout.id,
      description: `Hủy kỳ chi trả ${payout.payoutCode}.`,
      oldData: { status: payout.status },
      newData: {
        status: 'canceled',
        releasedItemIds: items.map((item) => item.id),
        reversedRecoveryIds: recoveryItems.map((item) => item.recoveryId),
      },
      context,
    },
    { transaction },
  );
};

export const updateLandlordPayoutStatus = async (
  adminId: number,
  payoutId: number,
  input: UpdateLandlordPayoutStatusInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const payout = (await LandlordPayout.findByPk(payoutId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as LandlordPayoutInstance | null;

    if (payout === null) {
      throw appError('LANDLORD_PAYOUT_NOT_FOUND');
    }

    const currentStatus = payout.status;
    const allowed =
      (currentStatus === 'pending' &&
        (input.status === 'processing' || input.status === 'canceled')) ||
      (currentStatus === 'processing' &&
        (input.status === 'paid' || input.status === 'failed')) ||
      (currentStatus === 'failed' && input.status === 'pending');

    if (!allowed) {
      throw appError('LANDLORD_PAYOUT_INVALID_STATE');
    }

    const note = input.note ?? payout.note;

    if (input.status === 'canceled') {
      await cancelPendingPayout(payout, adminId, note, context, transaction);
      return;
    }

    const now = new Date();
    const [updated] = await LandlordPayout.update(
      {
        status: input.status,
        processedBy: adminId,
        note,
        ...(input.status === 'paid' ? { paidAt: now } : {}),
        ...(input.status === 'failed' ? { failedAt: now } : {}),
        ...(input.status === 'pending' ? { failedAt: null } : {}),
      },
      { where: { id: payout.id, status: currentStatus }, transaction },
    );

    if (updated !== 1) {
      throw appError('LANDLORD_PAYOUT_INVALID_STATE');
    }

    const title =
      input.status === 'processing'
        ? 'Kỳ chi trả đang được xử lý'
        : input.status === 'paid'
          ? 'Kỳ chi trả đã hoàn tất'
          : input.status === 'failed'
            ? 'Kỳ chi trả thất bại'
            : 'Kỳ chi trả được mở lại';
    const message =
      input.status === 'processing'
        ? `Kỳ chi trả ${payout.payoutCode} đang được xử lý.`
        : input.status === 'paid'
          ? `Kỳ chi trả ${payout.payoutCode} đã được chi trả ${formatVnd(payout.netAmount)}.`
          : input.status === 'failed'
            ? `Kỳ chi trả ${payout.payoutCode} không thành công. Vui lòng liên hệ quản trị viên.`
            : `Kỳ chi trả ${payout.payoutCode} đã được mở lại để xử lý.`;

    await notify(
      payout.landlordId,
      'payment',
      title,
      message,
      'landlord_payout',
      payout.id,
      ['in_app', 'push'],
      { transaction },
    );

    await recordActivity(
      {
        userId: adminId,
        actionType: `landlord_payout.${input.status}`,
        entityType: 'landlord_payout',
        entityId: payout.id,
        description: `Cập nhật kỳ chi trả ${payout.payoutCode} sang ${input.status}.`,
        oldData: { status: currentStatus },
        newData: { status: input.status, note },
        context,
      },
      { transaction },
    );
  });

  return getLandlordPayoutDetail(payoutId);
};

export const getPayoutRecoveryDetail = async (recoveryId: number) => {
  const row = await repository.findPayoutRecoveryRow(recoveryId);

  if (row === null) {
    throw appError('PAYOUT_RECOVERY_NOT_FOUND');
  }

  return serializePayoutRecovery(row);
};

export const listPayoutRecoveries = async (
  query: ListPayoutRecoveriesQuery,
) => {
  const filter = {
    page: query.page,
    limit: query.limit,
    ...(query.status === undefined ? {} : { status: query.status }),
    ...(query.landlordId === undefined ? {} : { landlordId: query.landlordId }),
    ...(query.payoutId === undefined ? {} : { payoutId: query.payoutId }),
  };
  const [rows, total] = await Promise.all([
    repository.listPayoutRecoveryRows(filter),
    repository.countPayoutRecoveryRows(filter),
  ]);

  return {
    items: rows.map(serializePayoutRecovery),
    total,
  };
};

export const listMyPayoutRecoveries = async (
  landlordId: number,
  query: ListMyPayoutRecoveriesQuery,
) => {
  const filter = {
    page: query.page,
    limit: query.limit,
    landlordId,
    ...(query.status === undefined ? {} : { status: query.status }),
    ...(query.payoutId === undefined ? {} : { payoutId: query.payoutId }),
  };
  const [rows, total] = await Promise.all([
    repository.listPayoutRecoveryRows(filter),
    repository.countPayoutRecoveryRows(filter),
  ]);

  return {
    items: rows.map(serializePayoutRecovery),
    total,
  };
};

export const updatePayoutRecoveryStatus = async (
  adminId: number,
  recoveryId: number,
  input: UpdatePayoutRecoveryStatusInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const recovery = (await PayoutRefundRecovery.findByPk(recoveryId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as PayoutRefundRecoveryInstance | null;

    if (recovery === null) {
      throw appError('PAYOUT_RECOVERY_NOT_FOUND');
    }

    if (recovery.status !== 'pending') {
      throw appError('PAYOUT_RECOVERY_INVALID_STATE');
    }

    const now = new Date();
    const note = input.note ?? recovery.note;
    const recoveredAmount =
      input.status === 'recovered'
        ? formatMoney(recovery.amount)
        : formatMoney(recovery.recoveredAmount);

    const [updated] = await PayoutRefundRecovery.update(
      {
        status: input.status,
        recoveredAmount,
        processedBy: adminId,
        processedAt: now,
        note,
      },
      { where: { id: recovery.id, status: 'pending' }, transaction },
    );

    if (updated !== 1) {
      throw appError('PAYOUT_RECOVERY_INVALID_STATE');
    }

    const title =
      input.status === 'recovered'
        ? 'Đã thu hồi khoản hoàn tiền'
        : input.status === 'failed'
          ? 'Thu hồi khoản hoàn tiền thất bại'
          : 'Khoản thu hồi đã bị hủy';
    const message =
      input.status === 'recovered'
        ? `Khoản thu hồi ${formatVnd(recovery.amount)} đã được ghi nhận thu hồi đủ.`
        : input.status === 'failed'
          ? `Khoản thu hồi ${formatVnd(recovery.amount)} không thể thu tiếp.`
          : `Khoản thu hồi ${formatVnd(recovery.amount)} đã bị hủy.`;

    await notify(
      recovery.landlordId,
      'payment',
      title,
      message,
      'payout_refund_recovery',
      recovery.id,
      ['in_app'],
      { transaction },
    );

    await recordActivity(
      {
        userId: adminId,
        actionType: `payout_recovery.${input.status}`,
        entityType: 'payout_recovery',
        entityId: recovery.id,
        description: `Cập nhật khoản thu hồi #${recovery.id} sang ${input.status}.`,
        oldData: {
          status: recovery.status,
          recoveredAmount: formatMoney(recovery.recoveredAmount),
        },
        newData: { status: input.status, recoveredAmount, note },
        context,
      },
      { transaction },
    );
  });

  return getPayoutRecoveryDetail(recoveryId);
};
