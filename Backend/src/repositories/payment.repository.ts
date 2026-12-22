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

export interface PaymentAdminListFilter {
  status?: PaymentStatus;
  houseId?: number;
  landlordId?: number;
  limit: number;
  offset: number;
}

export interface PaymentRow {
  id: number;
  paymentCode: string;
  billId: number | null;
  depositId: number | null;
  payerId: number;
  landlordId: number;
  amount: string;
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
  landlordName: string | null;
  landlordPhone: string | null;
  legacyBillStatus: string | null;
  legacyPeriodStart: string | Date | null;
  legacyPeriodEnd: string | Date | null;
  legacyDueDate: string | Date | null;
  legacyTotalAmount: string | null;
  legacyPaidAmount: string | null;
}

export interface PaymentAllocationRow {
  id: number | null;
  paymentId: number;
  billId: number;
  amount: string;
  createdAt: Date | null;
  billCode: string;
  billStatus: string;
  periodStart: string | Date;
  periodEnd: string | Date;
  dueDate: string | Date;
  totalAmount: string;
  paidAmount: string;
}

export interface BillPaymentListFilter {
  limit: number;
  offset: number;
  status?: PaymentStatus;
}

export interface ReceivableRow {
  contractId: number;
  contractCode: string;
  tenantId: number;
  tenantFullName: string;
  tenantPhone: string | null;
  roomId: number;
  roomNumber: string;
  houseId: number;
  billCount: number | string;
  totalDue: string;
  overdueDue: string;
  oldestOverdueDueDate: string | Date | null;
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
         p.amount, p.method, p.receiverBankAccountId,
         p.transferContent, p.proofImageMediaId, p.status, p.confirmedBy,
         p.confirmedAt, p.rejectReason, p.paidAt, p.createdAt, p.updatedAt,
         d.depositCode, b.billCode, r.roomNumber,
         r.houseId, h.name AS houseName, h.slug AS houseSlug, h.address AS houseAddress,
         u.fullName AS payerName, u.phone AS payerPhone,
         l.fullName AS landlordName, l.phone AS landlordPhone,
         b.status AS legacyBillStatus, b.periodStart AS legacyPeriodStart,
         b.periodEnd AS legacyPeriodEnd, b.dueDate AS legacyDueDate,
         b.totalAmount AS legacyTotalAmount, b.paidAmount AS legacyPaidAmount
    FROM payments p
    LEFT JOIN deposits d ON d.id = p.depositId
    LEFT JOIN bills b ON b.id = p.billId
    LEFT JOIN contracts c ON c.id = b.contractId
    LEFT JOIN payment_allocations pamin ON pamin.id = (
      SELECT pa.id
        FROM payment_allocations pa
       WHERE pa.paymentId = p.id
       ORDER BY pa.billId ASC
       LIMIT 1
    )
    LEFT JOIN bills ab ON ab.id = pamin.billId
    LEFT JOIN contracts ac ON ac.id = ab.contractId
    LEFT JOIN rooms r ON r.id = COALESCE(d.roomId, c.roomId, ac.roomId) AND r.deletedAt IS NULL
    LEFT JOIN houses h ON h.id = r.houseId AND h.deletedAt IS NULL
    LEFT JOIN users u ON u.id = p.payerId AND u.deletedAt IS NULL
    LEFT JOIN users l ON l.id = p.landlordId AND l.deletedAt IS NULL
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

const adminWhere = (
  filter: PaymentAdminListFilter,
): { clause: string; replacements: Record<string, string | number> } => {
  const conditions: string[] = [];
  const replacements: Record<string, string | number> = {};

  if (filter.status !== undefined) {
    conditions.push('p.status = :status');
    replacements.status = filter.status;
  }
  if (filter.houseId !== undefined) {
    conditions.push('r.houseId = :houseId');
    replacements.houseId = filter.houseId;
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

export const listPaymentsForAdmin = async (
  filter: PaymentAdminListFilter,
): Promise<{ rows: PaymentRow[]; total: number }> => {
  const where = adminWhere(filter);
  const rows = await sequelize.query<PaymentRow>(
    `${detailSelect}
      ${where.clause}
      ORDER BY p.createdAt DESC, p.id DESC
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
       FROM payments p
       LEFT JOIN deposits d ON d.id = p.depositId
       LEFT JOIN bills b ON b.id = p.billId
       LEFT JOIN contracts c ON c.id = b.contractId
       LEFT JOIN payment_allocations pamin ON pamin.id = (
         SELECT pa.id FROM payment_allocations pa
          WHERE pa.paymentId = p.id ORDER BY pa.billId ASC LIMIT 1
       )
       LEFT JOIN bills ab ON ab.id = pamin.billId
       LEFT JOIN contracts ac ON ac.id = ab.contractId
       LEFT JOIN rooms r ON r.id = COALESCE(d.roomId, c.roomId, ac.roomId) AND r.deletedAt IS NULL
       ${where.clause}`,
    { replacements: where.replacements, type: QueryTypes.SELECT },
  );

  return { rows, total: Number(count?.total ?? 0) };
};

export const findPaymentRow = async (paymentId: number): Promise<PaymentRow | null> => {
  const rows = await sequelize.query<PaymentRow>(
    `${detailSelect} WHERE p.id = :paymentId LIMIT 1`,
    { replacements: { paymentId }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};

export const listPaymentsForBill = async (
  billId: number,
  filter: BillPaymentListFilter,
): Promise<{ rows: PaymentRow[]; total: number }> => {
  const statusClause =
    filter.status === undefined ? '' : 'AND p.status = :status';
  const statusReplacements =
    filter.status === undefined ? {} : { status: filter.status };

  const rows = await sequelize.query<PaymentRow>(
    `${detailSelect}
      LEFT JOIN payment_allocations pabi
        ON pabi.paymentId = p.id AND pabi.billId = :billId
      WHERE (pabi.id IS NOT NULL OR p.billId = :billId)
      ${statusClause}
      ORDER BY p.createdAt DESC, p.id DESC
      LIMIT :limit OFFSET :offset`,
    {
      replacements: {
        billId,
        ...statusReplacements,
        limit: filter.limit,
        offset: filter.offset,
      },
      type: QueryTypes.SELECT,
    },
  );

  const countRows = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(DISTINCT p.id) AS total
       FROM payments p
       LEFT JOIN payment_allocations pabi
         ON pabi.paymentId = p.id AND pabi.billId = :billId
      WHERE (pabi.id IS NOT NULL OR p.billId = :billId)
      ${statusClause}`,
    {
      replacements: { billId, ...statusReplacements },
      type: QueryTypes.SELECT,
    },
  );

  return { rows, total: Number(countRows[0]?.total ?? 0) };
};

export const listAllocationsForPayment = async (
  paymentId: number,
): Promise<PaymentAllocationRow[]> =>
  sequelize.query<PaymentAllocationRow>(
    `SELECT pa.id, pa.paymentId, pa.billId, pa.amount, pa.createdAt,
            b.billCode, b.status AS billStatus, b.periodStart, b.periodEnd,
            b.dueDate, b.totalAmount, b.paidAmount
       FROM payment_allocations pa
       JOIN bills b ON b.id = pa.billId
      WHERE pa.paymentId = :paymentId
      ORDER BY pa.billId ASC`,
    { replacements: { paymentId }, type: QueryTypes.SELECT },
  );

export const listAllocationsForPayments = async (
  paymentIds: number[],
): Promise<PaymentAllocationRow[]> => {
  if (paymentIds.length === 0) {
    return [];
  }

  return sequelize.query<PaymentAllocationRow>(
    `SELECT pa.id, pa.paymentId, pa.billId, pa.amount, pa.createdAt,
            b.billCode, b.status AS billStatus, b.periodStart, b.periodEnd,
            b.dueDate, b.totalAmount, b.paidAmount
       FROM payment_allocations pa
       JOIN bills b ON b.id = pa.billId
      WHERE pa.paymentId IN (:paymentIds)
      ORDER BY pa.paymentId ASC, pa.billId ASC`,
    { replacements: { paymentIds }, type: QueryTypes.SELECT },
  );
};

export const listReceivablesForHouse = async (
  houseId: number,
  overdueBefore: string,
  filter: { limit: number; offset: number },
): Promise<ReceivableRow[]> =>
  sequelize.query<ReceivableRow>(
    `SELECT c.id AS contractId, c.contractCode,
            u.id AS tenantId, u.fullName AS tenantFullName, u.phone AS tenantPhone,
            r.id AS roomId, r.roomNumber, r.houseId,
            COUNT(b.id) AS billCount,
            COALESCE(SUM(b.totalAmount - b.paidAmount), 0) AS totalDue,
            COALESCE(SUM(CASE WHEN b.dueDate < :overdueBefore
                              THEN b.totalAmount - b.paidAmount ELSE 0 END), 0) AS overdueDue,
            MIN(CASE WHEN b.dueDate < :overdueBefore THEN b.dueDate END) AS oldestOverdueDueDate
       FROM contracts c
       JOIN rooms r ON r.id = c.roomId AND r.deletedAt IS NULL
       JOIN users u ON u.id = c.tenantId AND u.deletedAt IS NULL
       JOIN bills b ON b.contractId = c.id
      WHERE r.houseId = :houseId
        AND b.status IN ('unpaid', 'partial', 'overdue')
      GROUP BY c.id, c.contractCode, u.id, u.fullName, u.phone,
               r.id, r.roomNumber, r.houseId
      ORDER BY CASE
                 WHEN MIN(CASE WHEN b.dueDate < :overdueBefore THEN b.dueDate END) IS NULL
                 THEN 1 ELSE 0
               END ASC,
               MIN(CASE WHEN b.dueDate < :overdueBefore THEN b.dueDate END) ASC,
               totalDue DESC, c.id ASC
      LIMIT :limit OFFSET :offset`,
    {
      replacements: {
        houseId,
        overdueBefore,
        limit: filter.limit,
        offset: filter.offset,
      },
      type: QueryTypes.SELECT,
    },
  );

export const countReceivableContracts = async (
  houseId: number,
): Promise<number> => {
  const rows = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(DISTINCT c.id) AS total
       FROM contracts c
       JOIN rooms r ON r.id = c.roomId AND r.deletedAt IS NULL
       JOIN users u ON u.id = c.tenantId AND u.deletedAt IS NULL
       JOIN bills b ON b.contractId = c.id
      WHERE r.houseId = :houseId
        AND b.status IN ('unpaid', 'partial', 'overdue')`,
    { replacements: { houseId }, type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.total ?? 0);
};

export const sumReceivablesForHouse = async (
  houseId: number,
  overdueBefore: string,
): Promise<{ totalDue: string; overdueDue: string }> => {
  const rows = await sequelize.query<{
    totalDue: string;
    overdueDue: string;
  }>(
    `SELECT COALESCE(SUM(b.totalAmount - b.paidAmount), 0) AS totalDue,
            COALESCE(SUM(CASE WHEN b.dueDate < :overdueBefore
                              THEN b.totalAmount - b.paidAmount ELSE 0 END), 0) AS overdueDue
       FROM contracts c
       JOIN rooms r ON r.id = c.roomId AND r.deletedAt IS NULL
       JOIN users u ON u.id = c.tenantId AND u.deletedAt IS NULL
       JOIN bills b ON b.contractId = c.id
      WHERE r.houseId = :houseId
        AND b.status IN ('unpaid', 'partial', 'overdue')`,
    { replacements: { houseId, overdueBefore }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? { totalDue: '0.00', overdueDue: '0.00' };
};

