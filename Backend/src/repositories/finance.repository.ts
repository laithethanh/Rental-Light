import { QueryTypes, type Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import type {
  LandlordPayoutStatus,
  PaymentRefundStatus,
  PaymentStatus,
} from '../models';

const toDbDateTime = (value: Date): string =>
  value.toISOString().slice(0, 19).replace('T', ' ');

export interface PaymentRefundRow {
  id: number;
  refundCode: string;
  paymentId: number;
  amount: string;
  reason: string;
  status: PaymentRefundStatus;
  requestedBy: number;
  processedBy: number | null;
  processedAt: Date | null;
  completedAt: Date | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
  paymentCode: string;
  paymentAmount: string;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  depositId: number | null;
  billId: number | null;
  payerId: number;
  payerName: string | null;
  payerPhone: string | null;
  landlordId: number;
  landlordName: string | null;
  requesterName: string | null;
  processorName: string | null;
}

export interface PaymentRefundListFilter {
  page: number;
  limit: number;
  status?: PaymentRefundStatus;
  paymentId?: number;
  landlordId?: number;
}

const paymentRefundSelect = `
  SELECT pr.id, pr.refundCode, pr.paymentId, pr.amount, pr.reason, pr.status,
         pr.requestedBy, pr.processedBy, pr.processedAt, pr.completedAt, pr.note,
         pr.createdAt, pr.updatedAt,
         p.paymentCode, p.amount AS paymentAmount, p.status AS paymentStatus,
         p.method AS paymentMethod, p.depositId, p.billId,
         p.payerId, p.landlordId,
         payer.fullName AS payerName, payer.phone AS payerPhone,
         landlord.fullName AS landlordName,
         requester.fullName AS requesterName,
         processor.fullName AS processorName
    FROM payment_refunds pr
    JOIN payments p ON p.id = pr.paymentId
    LEFT JOIN users payer ON payer.id = p.payerId
    LEFT JOIN users landlord ON landlord.id = p.landlordId
    LEFT JOIN users requester ON requester.id = pr.requestedBy
    LEFT JOIN users processor ON processor.id = pr.processedBy
`;

const paymentRefundWhere = (filter: PaymentRefundListFilter) => {
  const conditions: string[] = [];
  const replacements: Record<string, string | number> = {};

  if (filter.status !== undefined) {
    conditions.push('pr.status = :status');
    replacements.status = filter.status;
  }
  if (filter.paymentId !== undefined) {
    conditions.push('pr.paymentId = :paymentId');
    replacements.paymentId = filter.paymentId;
  }
  if (filter.landlordId !== undefined) {
    conditions.push('p.landlordId = :landlordId');
    replacements.landlordId = filter.landlordId;
  }

  return {
    clause: conditions.length === 0 ? '' : `WHERE ${conditions.join(' AND ')}`,
    replacements,
  };
};

export const listPaymentRefundRows = async (
  filter: PaymentRefundListFilter,
): Promise<PaymentRefundRow[]> => {
  const { clause, replacements } = paymentRefundWhere(filter);

  return sequelize.query<PaymentRefundRow>(
    `${paymentRefundSelect}
      ${clause}
      ORDER BY pr.createdAt DESC, pr.id DESC
      LIMIT :limit OFFSET :offset`,
    {
      replacements: {
        ...replacements,
        limit: filter.limit,
        offset: (filter.page - 1) * filter.limit,
      },
      type: QueryTypes.SELECT,
    },
  );
};

export const countPaymentRefundRows = async (
  filter: PaymentRefundListFilter,
): Promise<number> => {
  const { clause, replacements } = paymentRefundWhere(filter);
  const rows = await sequelize.query<{ total: string | number }>(
    `SELECT COUNT(*) AS total
       FROM payment_refunds pr
       JOIN payments p ON p.id = pr.paymentId
       ${clause}`,
    { replacements, type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.total ?? 0);
};

export const findPaymentRefundRow = async (
  refundId: number,
): Promise<PaymentRefundRow | null> => {
  const rows = await sequelize.query<PaymentRefundRow>(
    `${paymentRefundSelect} WHERE pr.id = :refundId LIMIT 1`,
    { replacements: { refundId }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};

export interface LandlordPayoutRow {
  id: number;
  payoutCode: string;
  landlordId: number;
  periodStart: string;
  periodEnd: string;
  grossAmount: string;
  commissionAmount: string;
  recoveryDeduction: string;
  netAmount: string;
  status: LandlordPayoutStatus;
  idempotencyKey: string;
  receiverBankAccountId: number | null;
  receiverBankName: string | null;
  receiverBankBin: string | null;
  receiverAccountNumber: string | null;
  receiverAccountHolder: string | null;
  requestedBy: number | null;
  processedBy: number | null;
  paidAt: Date | null;
  failedAt: Date | null;
  canceledAt: Date | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
  landlordName: string | null;
  landlordPhone: string | null;
  requesterName: string | null;
  processorName: string | null;
}

export interface LandlordPayoutListFilter {
  page: number;
  limit: number;
  status?: LandlordPayoutStatus;
  landlordId?: number;
}

const payoutSelect = `
  SELECT lp.id, lp.payoutCode, lp.landlordId, lp.periodStart, lp.periodEnd,
         lp.grossAmount, lp.commissionAmount, lp.recoveryDeduction, lp.netAmount,
         lp.status, lp.idempotencyKey,
         lp.receiverBankAccountId, lp.receiverBankName, lp.receiverBankBin,
         lp.receiverAccountNumber, lp.receiverAccountHolder,
         lp.requestedBy, lp.processedBy, lp.paidAt, lp.failedAt, lp.canceledAt,
         lp.note, lp.createdAt, lp.updatedAt,
         landlord.fullName AS landlordName, landlord.phone AS landlordPhone,
         requester.fullName AS requesterName,
         processor.fullName AS processorName
    FROM landlord_payouts lp
    JOIN users landlord ON landlord.id = lp.landlordId
    LEFT JOIN users requester ON requester.id = lp.requestedBy
    LEFT JOIN users processor ON processor.id = lp.processedBy
`;

const payoutWhere = (filter: LandlordPayoutListFilter) => {
  const conditions: string[] = [];
  const replacements: Record<string, string | number> = {};

  if (filter.status !== undefined) {
    conditions.push('lp.status = :status');
    replacements.status = filter.status;
  }
  if (filter.landlordId !== undefined) {
    conditions.push('lp.landlordId = :landlordId');
    replacements.landlordId = filter.landlordId;
  }

  return {
    clause: conditions.length === 0 ? '' : `WHERE ${conditions.join(' AND ')}`,
    replacements,
  };
};

export const listLandlordPayoutRows = async (
  filter: LandlordPayoutListFilter,
): Promise<LandlordPayoutRow[]> => {
  const { clause, replacements } = payoutWhere(filter);

  return sequelize.query<LandlordPayoutRow>(
    `${payoutSelect}
      ${clause}
      ORDER BY lp.createdAt DESC, lp.id DESC
      LIMIT :limit OFFSET :offset`,
    {
      replacements: {
        ...replacements,
        limit: filter.limit,
        offset: (filter.page - 1) * filter.limit,
      },
      type: QueryTypes.SELECT,
    },
  );
};

export const countLandlordPayoutRows = async (
  filter: LandlordPayoutListFilter,
): Promise<number> => {
  const { clause, replacements } = payoutWhere(filter);
  const rows = await sequelize.query<{ total: string | number }>(
    `SELECT COUNT(*) AS total
       FROM landlord_payouts lp
       ${clause}`,
    { replacements, type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.total ?? 0);
};

export const findLandlordPayoutRow = async (
  payoutId: number,
): Promise<LandlordPayoutRow | null> => {
  const rows = await sequelize.query<LandlordPayoutRow>(
    `${payoutSelect} WHERE lp.id = :payoutId LIMIT 1`,
    { replacements: { payoutId }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};

export interface PayoutItemRow {
  id: number;
  payoutId: number;
  paymentId: number;
  amount: string;
  commissionPercent: string;
  commissionAmount: string;
  netAmount: string;
  releasedAt: Date | null;
  createdAt: Date;
  paymentCode: string;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  payerId: number;
  payerName: string | null;
  payerPhone: string | null;
}

export const listPayoutItemRows = async (payoutId: number): Promise<PayoutItemRow[]> =>
  sequelize.query<PayoutItemRow>(
    `SELECT pi.id, pi.payoutId, pi.paymentId, pi.amount, pi.commissionPercent,
            pi.commissionAmount, pi.netAmount, pi.releasedAt, pi.createdAt,
            p.paymentCode, p.status AS paymentStatus, p.method AS paymentMethod,
            p.payerId, payer.fullName AS payerName, payer.phone AS payerPhone
       FROM payout_items pi
       JOIN payments p ON p.id = pi.paymentId
       LEFT JOIN users payer ON payer.id = p.payerId
      WHERE pi.payoutId = :payoutId
      ORDER BY pi.id ASC`,
    { replacements: { payoutId }, type: QueryTypes.SELECT },
  );

export interface PayoutRecoveryItemRow {
  id: number;
  payoutId: number;
  recoveryId: number;
  amount: string;
  createdAt: Date;
  refundId: number;
  refundCode: string;
  paymentId: number;
  paymentCode: string;
  recoveryAmount: string;
  recoveredAmount: string;
  recoveryStatus: string;
}

export const listPayoutRecoveryItemRows = async (
  payoutId: number,
): Promise<PayoutRecoveryItemRow[]> =>
  sequelize.query<PayoutRecoveryItemRow>(
    `SELECT pri.id, pri.payoutId, pri.recoveryId, pri.amount, pri.createdAt,
            rec.refundId, rec.paymentId,
            ref.refundCode, p.paymentCode,
            rec.amount AS recoveryAmount, rec.recoveredAmount,
            rec.status AS recoveryStatus
       FROM payout_recovery_items pri
       JOIN payout_refund_recoveries rec ON rec.id = pri.recoveryId
       JOIN payment_refunds ref ON ref.id = rec.refundId
       JOIN payments p ON p.id = rec.paymentId
      WHERE pri.payoutId = :payoutId
      ORDER BY pri.id ASC`,
    { replacements: { payoutId }, type: QueryTypes.SELECT },
  );

export interface PayoutRecoveryRow {
  id: number;
  payoutItemId: number;
  paymentId: number;
  refundId: number;
  landlordId: number;
  amount: string;
  recoveredAmount: string;
  status: 'pending' | 'recovered' | 'failed' | 'canceled';
  processedBy: number | null;
  processedAt: Date | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
  landlordName: string | null;
  landlordPhone: string | null;
  processorName: string | null;
  paymentCode: string;
  paymentAmount: string;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  payerId: number;
  payerName: string | null;
  payerPhone: string | null;
  refundCode: string;
  refundAmount: string;
  refundStatus: PaymentRefundStatus;
  payoutId: number;
  payoutCode: string;
  payoutStatus: LandlordPayoutStatus;
  payoutItemAmount: string;
  payoutItemNetAmount: string;
}

export interface PayoutRecoveryListFilter {
  page: number;
  limit: number;
  status?: PayoutRecoveryRow['status'];
  landlordId?: number;
  payoutId?: number;
}

const recoverySelect = `
  SELECT rr.id, rr.payoutItemId, rr.paymentId, rr.refundId, rr.landlordId,
         rr.amount, rr.recoveredAmount, rr.status, rr.processedBy, rr.processedAt,
         rr.note, rr.createdAt, rr.updatedAt,
         landlord.fullName AS landlordName, landlord.phone AS landlordPhone,
         processor.fullName AS processorName,
         p.paymentCode, p.amount AS paymentAmount, p.status AS paymentStatus,
         p.method AS paymentMethod, p.payerId,
         payer.fullName AS payerName, payer.phone AS payerPhone,
         ref.refundCode, ref.amount AS refundAmount, ref.status AS refundStatus,
         pi.payoutId, lp.payoutCode, lp.status AS payoutStatus,
         pi.amount AS payoutItemAmount, pi.netAmount AS payoutItemNetAmount
    FROM payout_refund_recoveries rr
    JOIN payment_refunds ref ON ref.id = rr.refundId
    JOIN payments p ON p.id = rr.paymentId
    JOIN payout_items pi ON pi.id = rr.payoutItemId
    JOIN landlord_payouts lp ON lp.id = pi.payoutId
    JOIN users landlord ON landlord.id = rr.landlordId
    LEFT JOIN users processor ON processor.id = rr.processedBy
    LEFT JOIN users payer ON payer.id = p.payerId
`;

const recoveryWhere = (filter: PayoutRecoveryListFilter) => {
  const conditions: string[] = [];
  const replacements: Record<string, string | number> = {};

  if (filter.status !== undefined) {
    conditions.push('rr.status = :status');
    replacements.status = filter.status;
  }
  if (filter.landlordId !== undefined) {
    conditions.push('rr.landlordId = :landlordId');
    replacements.landlordId = filter.landlordId;
  }
  if (filter.payoutId !== undefined) {
    conditions.push('pi.payoutId = :payoutId');
    replacements.payoutId = filter.payoutId;
  }

  return {
    clause: conditions.length === 0 ? '' : `WHERE ${conditions.join(' AND ')}`,
    replacements,
  };
};

export const listPayoutRecoveryRows = async (
  filter: PayoutRecoveryListFilter,
): Promise<PayoutRecoveryRow[]> => {
  const { clause, replacements } = recoveryWhere(filter);

  return sequelize.query<PayoutRecoveryRow>(
    `${recoverySelect}
      ${clause}
      ORDER BY rr.createdAt DESC, rr.id DESC
      LIMIT :limit OFFSET :offset`,
    {
      replacements: {
        ...replacements,
        limit: filter.limit,
        offset: (filter.page - 1) * filter.limit,
      },
      type: QueryTypes.SELECT,
    },
  );
};

export const countPayoutRecoveryRows = async (
  filter: PayoutRecoveryListFilter,
): Promise<number> => {
  const { clause, replacements } = recoveryWhere(filter);
  const rows = await sequelize.query<{ total: string | number }>(
    `SELECT COUNT(*) AS total
       FROM payout_refund_recoveries rr
       JOIN payout_items pi ON pi.id = rr.payoutItemId
       ${clause}`,
    { replacements, type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.total ?? 0);
};

export const findPayoutRecoveryRow = async (
  recoveryId: number,
): Promise<PayoutRecoveryRow | null> => {
  const rows = await sequelize.query<PayoutRecoveryRow>(
    `${recoverySelect} WHERE rr.id = :recoveryId LIMIT 1`,
    { replacements: { recoveryId }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};

export interface EligiblePayoutPaymentRow {
  id: number;
  amount: string;
  effectiveDate: string;
}

const eligiblePaymentConditions = `
  p.status = 'success'
  AND p.depositId IS NULL
  AND p.method <> 'deposit_offset'
  AND (p.billId IS NOT NULL OR EXISTS (
    SELECT 1 FROM payment_allocations pa WHERE pa.paymentId = p.id
  ))
  AND NOT EXISTS (
    SELECT 1 FROM payout_items pi
     WHERE pi.paymentId = p.id AND pi.releasedAt IS NULL
  )
`;

const effectivePaymentAt = 'COALESCE(p.paidAt, p.confirmedAt, p.createdAt)';

export const lockEligiblePaymentsForPayout = async (
  landlordId: number,
  cutoff: Date | null,
  transaction: Transaction,
): Promise<EligiblePayoutPaymentRow[]> => {
  const cutoffClause =
    cutoff === null ? '' : `AND ${effectivePaymentAt} < :cutoff`;
  const replacements: Record<string, string | number> = { landlordId };
  if (cutoff !== null) replacements.cutoff = toDbDateTime(cutoff);

  return sequelize.query<EligiblePayoutPaymentRow>(
    `SELECT p.id, p.amount,
            DATE(DATE_ADD(${effectivePaymentAt}, INTERVAL 7 HOUR)) AS effectiveDate
       FROM payments p
      WHERE p.landlordId = :landlordId
        AND ${eligiblePaymentConditions}
        ${cutoffClause}
      ORDER BY p.id ASC
      FOR UPDATE`,
    { replacements, transaction, type: QueryTypes.SELECT },
  );
};

export const listLandlordsWithEligiblePayments = async (
  cutoff: Date,
): Promise<number[]> => {
  const rows = await sequelize.query<{ landlordId: number }>(
    `SELECT DISTINCT p.landlordId
       FROM payments p
      WHERE ${eligiblePaymentConditions}
        AND ${effectivePaymentAt} < :cutoff
      ORDER BY p.landlordId ASC`,
    {
      replacements: { cutoff: toDbDateTime(cutoff) },
      type: QueryTypes.SELECT,
    },
  );

  return rows.map((row) => Number(row.landlordId));
};
