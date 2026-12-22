import { QueryTypes, type Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import type {
  MaintenancePriority,
  MaintenanceStatus,
} from '../models';

export interface MaintenanceListFilter {
  page: number;
  limit: number;
  status?: MaintenanceStatus;
  priority?: MaintenancePriority;
  houseId?: number;
}

export interface MaintenanceRequestRow {
  id: number;
  roomId: number;
  contractId: number | null;
  tenantId: number;
  title: string;
  description: string | null;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  assignedTo: number | null;
  rejectReason: string | null;
  estimatedCost: string | null;
  actualCost: string | null;
  costBearer: 'landlord' | 'tenant' | 'none';
  chargeBillId: number | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  roomNumber: string;
  houseId: number;
  houseName: string;
  tenantName: string;
  tenantPhone: string | null;
  assigneeName: string | null;
  imageCount: number;
  commentCount: number;
}

export interface MaintenanceImageRow {
  id: number;
  mediaId: number;
  createdAt: Date;
}

export interface MaintenanceCommentRow {
  id: number;
  userId: number;
  message: string;
  createdAt: Date;
  authorName: string;
}

interface WhereParts {
  clause: string;
  replacements: Record<string, unknown>;
}

const buildWhere = (
  owner: 'tenant' | 'house' | 'admin',
  ownerId: number,
  filter: MaintenanceListFilter,
): WhereParts => {
  const conditions: string[] = [];
  const replacements: Record<string, unknown> = {};

  if (owner === 'tenant') {
    conditions.push(`(mr.tenantId = :tenantId OR mr.contractId IN (
      SELECT c.id FROM contracts c WHERE c.tenantId = :tenantId
      UNION
      SELECT co.contractId FROM contract_occupants co
       WHERE co.userId = :tenantId AND co.moveOutDate IS NULL
    ))`);
    replacements.tenantId = ownerId;
  } else if (owner === 'house') {
    conditions.push('r.houseId = :houseId');
    replacements.houseId = ownerId;
  } else if (filter.houseId !== undefined) {
    conditions.push('r.houseId = :houseId');
    replacements.houseId = filter.houseId;
  }

  if (filter.status !== undefined) {
    conditions.push('mr.status = :status');
    replacements.status = filter.status;
  }

  if (filter.priority !== undefined) {
    conditions.push('mr.priority = :priority');
    replacements.priority = filter.priority;
  }

  return {
    clause: conditions.length === 0 ? '' : `WHERE ${conditions.join(' AND ')}`,
    replacements,
  };
};



const listJoin = `
  FROM maintenance_requests mr
  JOIN rooms r ON r.id = mr.roomId
  JOIN houses h ON h.id = r.houseId
  JOIN users u ON u.id = mr.tenantId
  LEFT JOIN users a ON a.id = mr.assignedTo
`;

const listSelect = `
  SELECT mr.id, mr.roomId, mr.contractId, mr.tenantId, mr.title, mr.description,
         mr.priority, mr.status, mr.assignedTo, mr.rejectReason,
         mr.estimatedCost, mr.actualCost, mr.costBearer, mr.chargeBillId,
         mr.resolvedAt, mr.createdAt, mr.updatedAt,
         r.roomNumber, r.houseId, h.name AS houseName,
         u.fullName AS tenantName, u.phone AS tenantPhone,
         a.fullName AS assigneeName,
         (SELECT COUNT(*) FROM maintenance_images mi WHERE mi.requestId = mr.id) AS imageCount,
         (SELECT COUNT(*) FROM maintenance_comments mc WHERE mc.requestId = mr.id) AS commentCount
`;

const listRows = async (
  owner: 'tenant' | 'house' | 'admin',
  ownerId: number,
  filter: MaintenanceListFilter,
): Promise<MaintenanceRequestRow[]> => {
  const where = buildWhere(owner, ownerId, filter);

  return sequelize.query<MaintenanceRequestRow>(
    `${listSelect}
     ${listJoin}
     ${where.clause}
     ORDER BY mr.createdAt DESC, mr.id DESC
     LIMIT :limit OFFSET :offset`,
    {
      replacements: {
        ...where.replacements,
        limit: filter.limit,
        offset: (filter.page - 1) * filter.limit,
      },
      type: QueryTypes.SELECT,
    },
  );
};

const countRows = async (
  owner: 'tenant' | 'house' | 'admin',
  ownerId: number,
  filter: MaintenanceListFilter,
): Promise<number> => {
  const where = buildWhere(owner, ownerId, filter);
  const rows = await sequelize.query<{ total: number }>(
    `SELECT COUNT(*) AS total ${listJoin} ${where.clause}`,
    { replacements: where.replacements, type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.total ?? 0);
};

export const listForTenant = async (
  tenantId: number,
  filter: MaintenanceListFilter,
): Promise<{ rows: MaintenanceRequestRow[]; total: number }> => {
  const [rows, total] = await Promise.all([
    listRows('tenant', tenantId, filter),
    countRows('tenant', tenantId, filter),
  ]);

  return { rows, total };
};

export const listForHouse = async (
  houseId: number,
  filter: MaintenanceListFilter,
): Promise<{ rows: MaintenanceRequestRow[]; total: number }> => {
  const [rows, total] = await Promise.all([
    listRows('house', houseId, filter),
    countRows('house', houseId, filter),
  ]);

  return { rows, total };
};

export const listForAdmin = async (
  filter: MaintenanceListFilter,
): Promise<{ rows: MaintenanceRequestRow[]; total: number }> => {
  const [rows, total] = await Promise.all([
    listRows('admin', 0, filter),
    countRows('admin', 0, filter),
  ]);

  return { rows, total };
};

export const findRequestRow = async (
  requestId: number,
): Promise<MaintenanceRequestRow | null> => {
  const rows = await sequelize.query<MaintenanceRequestRow>(
    `${listSelect}
     ${listJoin}
     WHERE mr.id = :requestId
     LIMIT 1`,
    { replacements: { requestId }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};

export const listImages = async (
  requestId: number,
): Promise<MaintenanceImageRow[]> =>
  sequelize.query<MaintenanceImageRow>(
    `SELECT id, mediaId, createdAt
       FROM maintenance_images
      WHERE requestId = :requestId
      ORDER BY id ASC`,
    { replacements: { requestId }, type: QueryTypes.SELECT },
  );

export const listComments = async (
  requestId: number,
): Promise<MaintenanceCommentRow[]> =>
  sequelize.query<MaintenanceCommentRow>(
    `SELECT mc.id, mc.userId, mc.message, mc.createdAt,
            u.fullName AS authorName
       FROM maintenance_comments mc
       JOIN users u ON u.id = mc.userId
      WHERE mc.requestId = :requestId
      ORDER BY mc.createdAt ASC, mc.id ASC`,
    { replacements: { requestId }, type: QueryTypes.SELECT },
  );

export const hasActiveMaintenanceAssignee = async (
  userId: number,
  houseId: number,
  transaction?: Transaction,
): Promise<boolean> => {
  const rows = await sequelize.query<{ ok: number }>(
    `SELECT 1 AS ok
       FROM users u
      WHERE u.id = :userId
        AND u.status = 'active'
        AND u.deletedAt IS NULL
        AND (
          EXISTS (
            SELECT 1 FROM houses h
             WHERE h.id = :houseId AND h.landlordId = :userId
          )
          OR EXISTS (
            SELECT 1
              FROM user_roles ur
              JOIN roles r ON r.id = ur.roleId
              JOIN role_permissions rp ON rp.roleId = ur.roleId
              JOIN permissions p ON p.id = rp.permissionId
             WHERE ur.userId = :userId
               AND ur.revokedAt IS NULL
               AND (ur.expiresAt IS NULL OR ur.expiresAt > NOW())
               AND r.scopeType = 'platform'
               AND p.code = 'maintenance:manage'
               AND p.isActive = TRUE
          )
        )
      LIMIT 1`,
    {
      replacements: { userId, houseId },
      type: QueryTypes.SELECT,
      ...(transaction === undefined ? {} : { transaction }),
    },
  );

  return rows.length > 0;
};

export const findCommentRow = async (
  commentId: number,
): Promise<MaintenanceCommentRow | null> => {
  const rows = await sequelize.query<MaintenanceCommentRow>(
    `SELECT mc.id, mc.userId, mc.message, mc.createdAt,
            u.fullName AS authorName
       FROM maintenance_comments mc
       JOIN users u ON u.id = mc.userId
      WHERE mc.id = :commentId
      LIMIT 1`,
    { replacements: { commentId }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};

