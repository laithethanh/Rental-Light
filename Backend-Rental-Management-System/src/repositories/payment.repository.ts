import { QueryTypes } from 'sequelize';
import { sequelize, type PaymentStatus } from '../models';

export interface PaymentCursor {
  createdAt: Date;
  id: number;
}

export interface PaymentListFilter {
  cursor?: PaymentCursor;
  status?: PaymentStatus;
  limit: number;
}

export interface PaymentRow {
  id: number;
  paymentCode: string;
  billId: number | null;
  depositId: number | null;
  payerId: number;
  landlordId: number;
  amount: string;
  collectionMode: string;
  method: string;
  receiverBankAccountId: number | null;
  transferContent: string | null;
  proofImageMediaId: number | null;
  status: PaymentStatus;
  confirmedBy: number | null;
  confirmedAt: Date | null;
  rejectReason: string | null;
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  depositCode: string | null;
  billCode: string | null;
  roomNumber: string | null;
  houseId: number | null;
  houseName: string | null;
  houseSlug: string | null;
  houseAddress: string | null;
  payerName: string | null;
  payerPhone: string | null;
}

const toDbDateTime = (value: Date): string =>
  value.toISOString().slice(0, 19).replace('T', ' ');

const whereClause = (filter: PaymentListFilter): string => {
  const conditions: string[] = [];

  if (filter.status !== undefined) conditions.push('p.status = :status');
  if (filter.cursor !== undefined) {
    conditions.push(
      '(p.createdAt < :cursorAt OR (p.createdAt = :cursorAt AND p.id < :cursorId))',
    );
  }

  return conditions.length === 0 ? '' : `AND ${conditions.join(' AND ')}`;
};

const listReplacements = (
  filter: PaymentListFilter,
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
  SELECT p.id, p.paymentCode, p.billId, p.depositId, p.payerId, p.landlordId,
         p.amount, p.collectionMode, p.method, p.receiverBankAccountId,
         p.transferContent, p.proofImageMediaId, p.status, p.confirmedBy,
         p.confirmedAt, p.rejectReason, p.paidAt, p.createdAt, p.updatedAt,
         d.depositCode, b.billCode, r.roomNumber,
         r.houseId, h.name AS houseName, h.slug AS houseSlug, h.address AS houseAddress,
         u.fullName AS payerName, u.phone AS payerPhone
    FROM payments p
    LEFT JOIN deposits d ON d.id = p.depositId
    LEFT JOIN bills b ON b.id = p.billId
    LEFT JOIN contracts c ON c.id = b.contractId
    LEFT JOIN rooms r ON r.id = COALESCE(d.roomId, c.roomId) AND r.deletedAt IS NULL
    LEFT JOIN houses h ON h.id = r.houseId AND h.deletedAt IS NULL
    LEFT JOIN users u ON u.id = p.payerId AND u.deletedAt IS NULL
`;

export const listPaymentsForPayer = async (
  payerId: number,
  filter: PaymentListFilter,
): Promise<PaymentRow[]> =>
  sequelize.query<PaymentRow>(
    `${detailSelect}
      WHERE p.payerId = :payerId
      ${whereClause(filter)}
      ORDER BY p.createdAt DESC, p.id DESC
      LIMIT :limit`,
    {
      replacements: listReplacements(filter, { payerId }),
      type: QueryTypes.SELECT,
    },
  );

export const listPaymentsForHouse = async (
  houseId: number,
  filter: PaymentListFilter,
): Promise<PaymentRow[]> =>
  sequelize.query<PaymentRow>(
    `${detailSelect}
      WHERE r.houseId = :houseId
      ${whereClause(filter)}
      ORDER BY p.createdAt DESC, p.id DESC
      LIMIT :limit`,
    {
      replacements: listReplacements(filter, { houseId }),
      type: QueryTypes.SELECT,
    },
  );

export const findPaymentRow = async (paymentId: number): Promise<PaymentRow | null> => {
  const rows = await sequelize.query<PaymentRow>(
    `${detailSelect} WHERE p.id = :paymentId LIMIT 1`,
    { replacements: { paymentId }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};
