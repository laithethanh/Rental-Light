import { Op, QueryTypes } from 'sequelize';
import { sequelize } from '../config/database';
import { Role, UserRole } from '../models';
import { STAFF_ASSIGNABLE_ROLE_NAMES } from '../constants/rbac';
import type { ListStaffQuery } from '../validators/property.validator';

interface StaffJoinRow {
  id: number;
  userId: number;
  roleId: number;
  scopeType: string;
  houseId: number | null;
  grantedBy: number | null;
  grantedAt: Date;
  expiresAt: Date | null;
  u_id: number;
  fullName: string;
  phone: string;
  email: string | null;
  avatarMediaId: number | null;
  status: string;
  u_createdAt: Date;
  role_name: string;
  role_displayName: string;
}

const escapeLike = (value: string): string => value.replace(/[!%_]/g, '!$&');

export const listHouseStaff = async (houseId: number, query: ListStaffQuery) => {
  const replacements: Record<string, unknown> = {
    houseId,
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
    roleNames: query.roleName === undefined ? [...STAFF_ASSIGNABLE_ROLE_NAMES] : [query.roleName],
  };
  const conditions = [
    'ur.revokedAt IS NULL',
    '(ur.expiresAt IS NULL OR ur.expiresAt > NOW())',
    "ur.scopeType = 'house'",
    'ur.houseId = :houseId',
    "r.scopeType = 'house'",
    'r.name IN (:roleNames)',
  ];

  if (query.status !== undefined) {
    conditions.push('u.status = :status');
    replacements.status = query.status;
  }

  if (query.search !== undefined && query.search !== '') {
    conditions.push(
      "(u.fullName LIKE :search ESCAPE '!' OR u.phone LIKE :search ESCAPE '!' OR u.email LIKE :search ESCAPE '!')",
    );
    replacements.search = `%${escapeLike(query.search)}%`;
  }

  const where = conditions.join(' AND ');
  const fromSql = `FROM user_roles ur
    JOIN users u ON u.id = ur.userId
    JOIN roles r ON r.id = ur.roleId
    WHERE ${where}`;

  const countRows = await sequelize.query<{ total: number }>(
    `SELECT COUNT(*) AS total ${fromSql}`,
    { replacements, type: QueryTypes.SELECT },
  );

  const rows = await sequelize.query<StaffJoinRow>(
    `SELECT ur.id, ur.userId, ur.roleId, ur.scopeType, ur.houseId, ur.grantedBy, ur.grantedAt, ur.expiresAt,
            u.id AS u_id, u.fullName, u.phone, u.email, u.avatarMediaId, u.status, u.createdAt AS u_createdAt,
            r.name AS role_name, r.displayName AS role_displayName
     ${fromSql}
     ORDER BY ur.grantedAt DESC, ur.id DESC
     LIMIT :limit OFFSET :offset`,
    { replacements, type: QueryTypes.SELECT },
  );

  return {
    rows: rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      roleId: row.roleId,
      scopeType: row.scopeType,
      houseId: row.houseId,
      grantedBy: row.grantedBy,
      grantedAt: row.grantedAt,
      expiresAt: row.expiresAt,
      user: {
        id: row.u_id,
        fullName: row.fullName,
        phone: row.phone,
        email: row.email,
        avatarMediaId: row.avatarMediaId,
        status: row.status,
        createdAt: row.u_createdAt,
      },
      role: {
        id: row.roleId,
        name: row.role_name,
        displayName: row.role_displayName,
      },
    })),
    total: Number(countRows[0]?.total ?? 0),
  };
};

export const listAssignableStaffRoles = () =>
  Role.findAll({
    where: { name: { [Op.in]: STAFF_ASSIGNABLE_ROLE_NAMES }, scopeType: 'house' },
    attributes: ['id', 'name', 'displayName', 'description'],
    order: [['id', 'ASC']],
  });

export const findStaffAssignmentById = (houseId: number, assignmentId: number) =>
  UserRole.findOne({
    where: { id: assignmentId, houseId, scopeType: 'house', revokedAt: null },
    attributes: ['id', 'userId', 'roleId', 'scopeType', 'houseId', 'grantedBy', 'grantedAt', 'expiresAt', 'revokedAt'],
  });

