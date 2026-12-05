import { Op } from 'sequelize';
import { Role, User, UserRole } from '../models';
import { STAFF_ASSIGNABLE_ROLE_NAMES } from '../constants/rbac';
import type { ListStaffQuery } from '../validators/property.validator';

export const listHouseStaff = async (houseId: number, query: ListStaffQuery) => {
  const roles = await Role.findAll({
    where: {
      name: query.roleName === undefined ? { [Op.in]: STAFF_ASSIGNABLE_ROLE_NAMES } : query.roleName,
      scopeType: 'house',
    },
    attributes: ['id', 'name', 'displayName'],
  });
  if (roles.length === 0) return { rows: [], total: 0 };

  const users = await User.findAll({
    where: {
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.search === undefined || query.search === ''
        ? {}
        : {
            [Op.or]: [
              { fullName: { [Op.like]: `%${query.search}%` } },
              { phone: { [Op.like]: `%${query.search}%` } },
              { email: { [Op.like]: `%${query.search}%` } },
            ],
          }),
    },
    attributes: ['id', 'fullName', 'phone', 'email', 'avatarMediaId', 'status', 'createdAt'],
  });
  if (users.length === 0) return { rows: [], total: 0 };

  const result = await UserRole.findAndCountAll({
    where: {
      revokedAt: null,
      [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: new Date() } }],
      scopeType: 'house',
      houseId,
      roleId: { [Op.in]: roles.map((role) => role.get('id') as number) },
      userId: { [Op.in]: users.map((user) => user.get('id') as number) },
    },
    attributes: ['id', 'userId', 'roleId', 'scopeType', 'houseId', 'grantedBy', 'grantedAt', 'expiresAt'],
    order: [['grantedAt', 'DESC'], ['id', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  const userById = new Map(users.map((user) => [user.get('id') as number, user.get({ plain: true }) as unknown as Record<string, unknown>]));
  const roleById = new Map(roles.map((role) => [role.get('id') as number, role.get({ plain: true }) as unknown as Record<string, unknown>]));
  const rows = result.rows.map((assignment) => {
    const value = assignment.get({ plain: true }) as unknown as Record<string, unknown>;
    return {
      ...value,
      user: userById.get(Number(value.userId)) ?? null,
      role: roleById.get(Number(value.roleId)) ?? null,
    };
  });
  return { rows, total: result.count };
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

