import { QueryTypes, type Transaction } from 'sequelize';
import { sequelize, type ContractStatus } from '../models';

export interface ContractListFilter {
  userId: number;
  canViewAll: boolean;
  as?: 'tenant' | 'landlord';
  houseId?: number;
  status?: ContractStatus;
  limit: number;
  offset: number;
}

export interface ContractRow {
  id: number;
  contractCode: string;
  roomId: number;
  landlordId: number;
  tenantId: number;
  startDate: string;
  endDate: string | null;
  monthlyRent: string;
  depositAmount: string;
  paymentCycle: number;
  paymentDueDay: number;
  noticeDays: number;
  status: ContractStatus;
  signedAt: Date | null;
  terminatedAt: Date | null;
  terminationReason: string | null;
  contractPdfMediaId: number | null;
  note: string | null;
  createdBy: number | null;
  renewedFromContractId: number | null;
  createdAt: Date;
  updatedAt: Date;
  roomNumber: string;
  houseId: number;
  houseName: string;
  houseSlug: string;
  houseAddress: string;
  tenantFullName: string;
  tenantPhone: string;
  landlordFullName: string;
  landlordPhone: string;
}

const SELECT_COLUMNS = `
  c.id,
  c.contractCode,
  c.roomId,
  c.landlordId,
  c.tenantId,
  c.startDate,
  c.endDate,
  c.monthlyRent,
  c.depositAmount,
  c.paymentCycle,
  c.paymentDueDay,
  c.noticeDays,
  c.status,
  c.signedAt,
  c.terminatedAt,
  c.terminationReason,
  c.contractPdfMediaId,
  c.note,
  c.createdBy,
  c.renewedFromContractId,
  c.createdAt,
  c.updatedAt,
  r.roomNumber AS roomNumber,
  h.id AS houseId,
  h.name AS houseName,
  h.slug AS houseSlug,
  h.address AS houseAddress,
  tenant.fullName AS tenantFullName,
  tenant.phone AS tenantPhone,
  landlord.fullName AS landlordFullName,
  landlord.phone AS landlordPhone
`;

const FROM_JOINS = `
  FROM contracts c
  JOIN rooms r ON r.id = c.roomId
  JOIN houses h ON h.id = r.houseId
  JOIN users tenant ON tenant.id = c.tenantId
  JOIN users landlord ON landlord.id = c.landlordId
`;

const tenantParticipationClause = `
    AND (
      c.tenantId = :userId
      OR EXISTS (
        SELECT 1 FROM contract_occupants o
        WHERE o.contractId = c.id
          AND o.userId = :userId
          AND o.moveOutDate IS NULL
      )
    )
  `;

const landlordParticipationClause = `
    AND (
      h.landlordId = :userId
      OR EXISTS (
        SELECT 1
        FROM user_roles ur
        JOIN role_permissions rp ON rp.roleId = ur.roleId
        JOIN permissions p ON p.id = rp.permissionId AND p.isActive = TRUE
        WHERE ur.userId = :userId
          AND ur.scopeType = 'house'
          AND ur.houseId = r.houseId
          AND ur.revokedAt IS NULL
          AND (ur.expiresAt IS NULL OR ur.expiresAt > NOW())
          AND p.code IN ('contract:view', 'contract:manage')
      )
    )
  `;

const participationClause = (
  canViewAll: boolean,
  as?: 'tenant' | 'landlord',
): string => {
  if (canViewAll) {
    return '';
  }

  if (as === 'tenant') {
    return tenantParticipationClause;
  }

  if (as === 'landlord') {
    return landlordParticipationClause;
  }

  return `
    AND (
      c.tenantId = :userId
      OR h.landlordId = :userId
      OR EXISTS (
        SELECT 1 FROM contract_occupants o
        WHERE o.contractId = c.id
          AND o.userId = :userId
          AND o.moveOutDate IS NULL
      )
      OR EXISTS (
        SELECT 1
        FROM user_roles ur
        JOIN role_permissions rp ON rp.roleId = ur.roleId
        JOIN permissions p ON p.id = rp.permissionId AND p.isActive = TRUE
        WHERE ur.userId = :userId
          AND ur.scopeType = 'house'
          AND ur.houseId = r.houseId
          AND ur.revokedAt IS NULL
          AND (ur.expiresAt IS NULL OR ur.expiresAt > NOW())
          AND p.code IN ('contract:view', 'contract:manage')
      )
    )
  `;
};

const buildWhere = (
  filter: ContractListFilter,
): { clause: string; replacements: Record<string, unknown> } => {
  const clauses: string[] = [];
  const replacements: Record<string, unknown> = { userId: filter.userId };

  clauses.push(participationClause(filter.canViewAll, filter.as));

  if (filter.houseId !== undefined) {
    clauses.push('AND r.houseId = :houseId');
    replacements.houseId = filter.houseId;
  }

  if (filter.status !== undefined) {
    clauses.push('AND c.status = :status');
    replacements.status = filter.status;
  }

  return { clause: clauses.join(' '), replacements };
};

export const listContracts = async (
  filter: ContractListFilter,
): Promise<{ rows: ContractRow[]; total: number }> => {
  const { clause, replacements } = buildWhere(filter);

  const countRows = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(*) AS total ${FROM_JOINS} WHERE 1 = 1 ${clause}`,
    {
      replacements,
      type: QueryTypes.SELECT,
    },
  );

  const rows = await sequelize.query<ContractRow>(
    `SELECT ${SELECT_COLUMNS} ${FROM_JOINS}
     WHERE 1 = 1 ${clause}
     ORDER BY c.createdAt DESC, c.id DESC
     LIMIT :limit OFFSET :offset`,
    {
      replacements: {
        ...replacements,
        limit: filter.limit,
        offset: filter.offset,
      },
      type: QueryTypes.SELECT,
    },
  );

  return { rows, total: Number(countRows[0]?.total ?? 0) };
};

export const findContractRow = async (
  contractId: number,
  transaction?: Transaction,
): Promise<ContractRow | null> => {
  const rows = await sequelize.query<ContractRow>(
    `SELECT ${SELECT_COLUMNS} ${FROM_JOINS} WHERE c.id = :contractId LIMIT 1`,
    {
      replacements: { contractId },
      type: QueryTypes.SELECT,
      ...(transaction === undefined ? {} : { transaction }),
    },
  );

  return rows[0] ?? null;
};
