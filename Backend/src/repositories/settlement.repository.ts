import { QueryTypes } from 'sequelize';
import { sequelize, type SettlementStatus } from '../models';

export interface SettlementAdminListFilter {
  status?: SettlementStatus;
  houseId?: number;
  limit: number;
  offset: number;
}

export interface SettlementAdminRow {
  id: number;
  contractId: number;
  contractCode: string;
  finalBillId: number | null;
  depositHeld: string;
  damageDeduction: string;
  unpaidDeduction: string;
  otherDeduction: string;
  refundAmount: string;
  amountDue: string;
  debtDueDate: string | null;
  status: SettlementStatus;
  settledBy: number;
  settledAt: Date | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
  tenantId: number;
  landlordId: number;
  roomNumber: string;
  houseId: number;
  houseName: string;
  tenantName: string;
  tenantPhone: string | null;
  landlordName: string;
  landlordPhone: string | null;
  settlerName: string | null;
}

const selectSql = `
  SELECT cs.id, cs.contractId, c.contractCode, cs.finalBillId,
         cs.depositHeld, cs.damageDeduction, cs.unpaidDeduction,
         cs.otherDeduction, cs.refundAmount, cs.amountDue,
         cs.debtDueDate, cs.status, cs.settledBy, cs.settledAt,
         cs.note, cs.createdAt, cs.updatedAt,
         c.tenantId, c.landlordId,
         r.roomNumber, r.houseId, h.name AS houseName,
         u.fullName AS tenantName, u.phone AS tenantPhone,
         l.fullName AS landlordName, l.phone AS landlordPhone,
         su.fullName AS settlerName
    FROM contract_settlements cs
    JOIN contracts c ON c.id = cs.contractId
    JOIN rooms r ON r.id = c.roomId
    JOIN houses h ON h.id = r.houseId
    JOIN users u ON u.id = c.tenantId
    JOIN users l ON l.id = c.landlordId
    LEFT JOIN users su ON su.id = cs.settledBy
`;

const adminWhere = (
  filter: SettlementAdminListFilter,
): { clause: string; replacements: Record<string, string | number> } => {
  const conditions: string[] = [];
  const replacements: Record<string, string | number> = {};

  if (filter.status !== undefined) {
    conditions.push('cs.status = :status');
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

export const listSettlementsForAdmin = async (
  filter: SettlementAdminListFilter,
): Promise<{ rows: SettlementAdminRow[]; total: number }> => {
  const where = adminWhere(filter);
  const rows = await sequelize.query<SettlementAdminRow>(
    `${selectSql}
      ${where.clause}
      ORDER BY cs.createdAt DESC, cs.id DESC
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
       FROM contract_settlements cs
       JOIN contracts c ON c.id = cs.contractId
       JOIN rooms r ON r.id = c.roomId
       ${where.clause}`,
    { replacements: where.replacements, type: QueryTypes.SELECT },
  );

  return { rows, total: Number(count?.total ?? 0) };
};

export const findSettlementAdminRow = async (
  settlementId: number,
): Promise<SettlementAdminRow | null> => {
  const rows = await sequelize.query<SettlementAdminRow>(
    `${selectSql}
      WHERE cs.id = :settlementId
      LIMIT 1`,
    { replacements: { settlementId }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};
