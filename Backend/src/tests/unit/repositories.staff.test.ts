import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Op } from 'sequelize';

const mocks = vi.hoisted(() => ({
  roleFindAll: vi.fn(),
  userRoleFindOne: vi.fn(),
  sequelizeQuery: vi.fn(),
}));

vi.mock('../../models', () => ({
  Role: { findAll: mocks.roleFindAll },
  UserRole: { findOne: mocks.userRoleFindOne },
}));

vi.mock('../../config/database', () => ({
  sequelize: { query: mocks.sequelizeQuery },
}));

import { findStaffAssignmentById, listAssignableStaffRoles, listHouseStaff } from '../../repositories/staff.repository';

const query = {
  page: 1,
  limit: 10,
} as const;

const role = (id: number, name: string) => ({
  get: vi.fn((field: string | { plain: true }) =>
    typeof field === 'string' ? (field === 'id' ? id : name) : { id, name, displayName: name },
  ),
});

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.roleFindAll.mockResolvedValue([]);
  mocks.userRoleFindOne.mockResolvedValue(null);
  mocks.sequelizeQuery.mockResolvedValue([{ total: 0 }]);
});

describe('staff repository', () => {
  it('returns an empty page when no assignments exist', async () => {
    mocks.sequelizeQuery
      .mockResolvedValueOnce([{ total: 0 }])
      .mockResolvedValueOnce([]);

    await expect(listHouseStaff(5, query)).resolves.toEqual({ rows: [], total: 0 });
    expect(mocks.sequelizeQuery).toHaveBeenCalledTimes(2);
    expect(mocks.sequelizeQuery).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('COUNT(*)'),
      expect.objectContaining({
        replacements: expect.objectContaining({ houseId: 5, limit: 10, offset: 0 }),
      }),
    );
  });

  it('filters by role, status and search, then resolves related users and roles', async () => {
    mocks.sequelizeQuery
      .mockResolvedValueOnce([{ total: 1 }])
      .mockResolvedValueOnce([
        {
          id: 11,
          userId: 7,
          roleId: 1,
          scopeType: 'house',
          houseId: 5,
          grantedBy: 3,
          grantedAt: new Date('2024-01-01T00:00:00Z'),
          expiresAt: null,
          u_id: 7,
          fullName: 'Alice',
          phone: '0900000000',
          email: null,
          avatarMediaId: null,
          status: 'active',
          u_createdAt: new Date('2023-01-01T00:00:00Z'),
          role_name: 'house_manager',
          role_displayName: 'Quản lý nhà',
        },
      ]);

    const result = await listHouseStaff(5, {
      ...query,
      roleName: 'house_manager',
      status: 'active',
      search: 'alice',
    });

    expect(result).toEqual({
      total: 1,
      rows: [
        {
          id: 11,
          userId: 7,
          roleId: 1,
          scopeType: 'house',
          houseId: 5,
          grantedBy: 3,
          grantedAt: new Date('2024-01-01T00:00:00Z'),
          expiresAt: null,
          user: {
            id: 7,
            fullName: 'Alice',
            phone: '0900000000',
            email: null,
            avatarMediaId: null,
            status: 'active',
            createdAt: new Date('2023-01-01T00:00:00Z'),
          },
          role: { id: 1, name: 'house_manager', displayName: 'Quản lý nhà' },
        },
      ],
    });

    expect(mocks.sequelizeQuery).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('COUNT(*)'),
      expect.objectContaining({
        replacements: expect.objectContaining({
          houseId: 5,
          roleNames: ['house_manager'],
          status: 'active',
          search: '%alice%',
        }),
      }),
    );
  });

  it('uses all assignable house roles when no role filter is provided and handles empty search', async () => {
    mocks.sequelizeQuery
      .mockResolvedValueOnce([{ total: 0 }])
      .mockResolvedValueOnce([]);

    await listHouseStaff(5, { ...query, search: '' });

    const firstCall = mocks.sequelizeQuery.mock.calls[0] as [string, { replacements: Record<string, unknown> }];
    expect(firstCall[0]).toContain('COUNT(*)');
    expect(firstCall[1].replacements.roleNames).toEqual(
      expect.arrayContaining(['house_manager', 'house_caretaker', 'house_accountant']),
    );
    expect(firstCall[1].replacements).not.toHaveProperty('search');
    expect(firstCall[1].replacements).not.toHaveProperty('status');
  });

  it('returns the allowed staff roles in id order', async () => {
    const roles = [role(1, 'house_manager'), role(2, 'house_caretaker')];
    mocks.roleFindAll.mockResolvedValueOnce(roles);

    await expect(listAssignableStaffRoles()).resolves.toBe(roles);
    expect(mocks.roleFindAll).toHaveBeenCalledWith({
      where: { name: { [Op.in]: expect.any(Array) }, scopeType: 'house' },
      attributes: ['id', 'name', 'displayName', 'description'],
      order: [['id', 'ASC']],
    });
  });

  it('falls back to a zero total when the count query returns no rows', async () => {
    mocks.sequelizeQuery
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    await expect(listHouseStaff(5, query)).resolves.toEqual({ rows: [], total: 0 });
  });

  it('looks up a staff assignment scoped to its house', async () => {
    const row = { id: 10, userId: 7, roleId: 2, houseId: 5, revokedAt: null };
    mocks.userRoleFindOne.mockResolvedValueOnce(row);

    await expect(findStaffAssignmentById(5, 10)).resolves.toBe(row);
    expect(mocks.userRoleFindOne).toHaveBeenCalledWith({
      where: { id: 10, houseId: 5, scopeType: 'house', revokedAt: null },
      attributes: [
        'id',
        'userId',
        'roleId',
        'scopeType',
        'houseId',
        'grantedBy',
        'grantedAt',
        'expiresAt',
        'revokedAt',
      ],
    });
  });
});
