import { QueryTypes } from 'sequelize';
import { sequelize, type DepositStatus } from '../models';

export interface DepositCursor {
  createdAt: Date;
  id: number;
}

export interface DepositListFilter {
  cursor?: DepositCursor;
  status?: DepositStatus;
  limit: number;
}

export interface DepositRow {
  id: number;
  depositCode: string;
  userId: number;
  roomId: number;
  rentalRequestId: number | null;
  contractId: number | null;
  amount: string;
  status: DepositStatus;
  expiredAt: Date;
  refundAmount: string;
  forfeitedAmount: string;
  refundReason: string | null;
  refundedAt: Date | null;
  refundedBy: number | null;
  createdAt: Date;
  updatedAt: Date;
  roomNumber: string;
  houseId: number;
  houseName: string;
  houseSlug: string;
  houseAddress: string;
  landlordId: number;
  defaultBankAccountId: number | null;
  allowDirectPayment: boolean;
  tenantName: string | null;
  tenantPhone: string | null;
}

export interface DepositRefundTransferRow {
  id: number;
  depositId: number;
  amount: string;
  transferMethod: string;
  transferCode: string | null;
  receiverAccount: string | null;
  status: string;
  confirmedBy: number | null;
  confirmedAt: Date | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DepositPaymentRow {
  id: number;
  paymentCode: string;
  amount: string;
  method: string;
  status: string;
  confirmedAt: Date | null;
  rejectReason: string | null;
  createdAt: Date;
}

const toDbDateTime = (value: Date): string =>
  value.toISOString().slice(0, 19).replace('T', ' ');

const whereClause = (filter: DepositListFilter, alias: string): string => {
  const conditions: string[] = [];

  if (filter.status !== undefined) conditions.push(`${alias}.status = :status`);
  if (filter.cursor !== undefined) {
    conditions.push(
      `(${alias}.createdAt < :cursorAt OR (${alias}.createdAt = :cursorAt AND ${alias}.id < :cursorId))`,
    );
  }

  return conditions.length === 0 ? '' : `AND ${conditions.join(' AND ')}`;
};

const listReplacements = (
  filter: DepositListFilter,
  extra: Record<string, number>,
): Record<string, string | number> => {
  const replacements: Record<string, string | number> = {
    ...extra,
    limit: filter.limit,
  };

  if (filter.status !== undefined) replacements.status = filter.status;
  if (filter.cursor !== undefined) {
    replacements.cursorAt = toDbDateTime(filter.cursor.createdAt);
    replacements.cursorId = filter.cursor.id;
  }

  return replacements;
};

const detailSelect = `
  SELECT d.id, d.depositCode, d.userId, d.roomId, d.rentalRequestId,
         d.contractId, d.amount, d.status, d.expiredAt, d.refundAmount,
         d.forfeitedAmount, d.refundReason, d.refundedAt, d.refundedBy,
         d.createdAt, d.updatedAt,
         r.roomNumber, r.houseId,
         h.name AS houseName, h.slug AS houseSlug, h.address AS houseAddress,
         h.landlordId, h.defaultBankAccountId,
         h.allowDirectPayment,
         u.fullName AS tenantName, u.phone AS tenantPhone
    FROM deposits d
    JOIN rooms r ON r.id = d.roomId AND r.deletedAt IS NULL
    JOIN houses h ON h.id = r.houseId AND h.deletedAt IS NULL
    LEFT JOIN users u ON u.id = d.userId AND u.deletedAt IS NULL
`;

export const listDepositsForTenant = async (
  userId: number,
  filter: DepositListFilter,
): Promise<DepositRow[]> =>
  sequelize.query<DepositRow>(
    `${detailSelect}
      WHERE d.userId = :userId
      ${whereClause(filter, 'd')}
      ORDER BY d.createdAt DESC, d.id DESC
      LIMIT :limit`,
    {
      replacements: listReplacements(filter, { userId }),
      type: QueryTypes.SELECT,
    },
  );

export const listDepositsForHouse = async (
  houseId: number,
  filter: DepositListFilter,
): Promise<DepositRow[]> =>
  sequelize.query<DepositRow>(
    `${detailSelect}
      WHERE r.houseId = :houseId
      ${whereClause(filter, 'd')}
      ORDER BY d.createdAt DESC, d.id DESC
      LIMIT :limit`,
    {
      replacements: listReplacements(filter, { houseId }),
      type: QueryTypes.SELECT,
    },
  );

export interface DepositAdminListFilter {
  status?: DepositStatus;
  houseId?: number;
  limit: number;
  offset: number;
}

const adminDepositWhere = (
  filter: DepositAdminListFilter,
): { clause: string; replacements: Record<string, string | number> } => {
  const conditions: string[] = [];
  const replacements: Record<string, string | number> = {};

  if (filter.status !== undefined) {
    conditions.push('d.status = :status');
    replacements.status = filter.status;
  }
  if (filter.houseId !== undefined) {
    conditions.push('r.houseId = :houseId');
    replacements.houseId = filter.houseId;
  }

  return {
    clause: conditions.length === 0 ? '' : `WHERE ${conditions.join(' AND ')}`,
    replacements,
  };
};

export const listDepositsForAdmin = async (
  filter: DepositAdminListFilter,
): Promise<{ rows: DepositRow[]; total: number }> => {
  const where = adminDepositWhere(filter);
  const rows = await sequelize.query<DepositRow>(
    `${detailSelect}
      ${where.clause}
      ORDER BY d.createdAt DESC, d.id DESC
      LIMIT :limit OFFSET :offset`,
    {
      replacements: {
        ...where.replacements,
        limit: filter.limit,
        offset: filter.offset,
      },
      type: QueryTypes.SELECT,
    },
  );

  const [count] = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(*) AS total
       FROM deposits d
       JOIN rooms r ON r.id = d.roomId AND r.deletedAt IS NULL
       JOIN houses h ON h.id = r.houseId AND h.deletedAt IS NULL
       ${where.clause}`,
    { replacements: where.replacements, type: QueryTypes.SELECT },
  );

  return { rows, total: Number(count?.total ?? 0) };
};

export const countDepositsByStatusForHouse = async (
  houseId: number,
): Promise<Array<{ status: DepositStatus; count: number }>> =>
  sequelize.query<{ status: DepositStatus; count: number }>(
    `SELECT d.status AS status, COUNT(*) AS count
       FROM deposits d
       JOIN rooms r ON r.id = d.roomId AND r.deletedAt IS NULL
       JOIN houses h ON h.id = r.houseId AND h.deletedAt IS NULL
      WHERE r.houseId = :houseId
      GROUP BY d.status`,
    { replacements: { houseId }, type: QueryTypes.SELECT },
  );

export const countExpiringDepositsForHouse = async (houseId: number): Promise<number> => {
  const rows = await sequelize.query<{ count: number }>(
    `SELECT COUNT(*) AS count
       FROM deposits d
       JOIN rooms r ON r.id = d.roomId AND r.deletedAt IS NULL
       JOIN houses h ON h.id = r.houseId AND h.deletedAt IS NULL
      WHERE r.houseId = :houseId
        AND d.status = 'pending'
        AND d.expiredAt > NOW()
        AND d.expiredAt <= DATE_ADD(NOW(), INTERVAL 24 HOUR)`,
    { replacements: { houseId }, type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.count ?? 0);
};

export const findDepositRow = async (depositId: number): Promise<DepositRow | null> => {
  const rows = await sequelize.query<DepositRow>(
    `${detailSelect} WHERE d.id = :depositId LIMIT 1`,
    { replacements: { depositId }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};

export const listRefundTransfers = async (
  depositId: number,
): Promise<DepositRefundTransferRow[]> =>
  sequelize.query<DepositRefundTransferRow>(
    `SELECT id, depositId, amount, transferMethod, transferCode, receiverAccount,
            status, confirmedBy, confirmedAt, note, createdAt, updatedAt
       FROM deposit_refund_transfers
      WHERE depositId = :depositId
      ORDER BY createdAt DESC, id DESC`,
    { replacements: { depositId }, type: QueryTypes.SELECT },
  );

export interface ActiveDepositPaymentRow extends DepositPaymentRow {
  depositId: number;
}

export const listActiveDepositPayments = async (
  depositIds: number[],
): Promise<ActiveDepositPaymentRow[]> => {
  if (depositIds.length === 0) {
    return [];
  }

  return sequelize.query<ActiveDepositPaymentRow>(
    `SELECT id, depositId, paymentCode, amount, method, status,
            confirmedAt, rejectReason, createdAt
       FROM payments
      WHERE depositId IN (:depositIds)
        AND status IN ('pending', 'awaiting_confirmation')
      ORDER BY createdAt DESC, id DESC`,
    { replacements: { depositIds }, type: QueryTypes.SELECT },
  );
};

export const listDepositPayments = async (depositId: number): Promise<DepositPaymentRow[]> =>
  sequelize.query<DepositPaymentRow>(
    `SELECT id, paymentCode, amount, method, status,
            confirmedAt, rejectReason, createdAt
       FROM payments
      WHERE depositId = :depositId
      ORDER BY createdAt DESC, id DESC`,
    { replacements: { depositId }, type: QueryTypes.SELECT },
  );

