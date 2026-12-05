import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Op } from 'sequelize';

const mocks = vi.hoisted(() => ({
  roleFindAll: vi.fn(),
  userFindAll: vi.fn(),
  userRoleFindAndCountAll: vi.fn(),
}));

vi.mock('../../models', () => ({
  Role: { findAll: mocks.roleFindAll },
  User: { findAll: mocks.userFindAll },
  UserRole: { findAndCountAll: mocks.userRoleFindAndCountAll },
}));

import { listAssignableStaffRoles, listHouseStaff } from '../../repositories/staff.repository';

const query = {
  page: 1,
  limit: 10,
} as const;

const role = (id: number, name: string) => ({
  get: vi.fn((field: string | { plain: true }) =>
    typeof field === 'string' ? (field === 'id' ? id : name) : { id, name, displayName: name },
  ),
});

const user = (id: number) => ({
  get: vi.fn((field: string | { plain: true }) =>
    typeof field === 'string' ? id : { id, fullName: `User ${id}` },
  ),
});

const assignment = (values: Record<string, unknown>) => ({
  get: vi.fn(() => values),
});

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.roleFindAll.mockResolvedValue([]);
  mocks.userFindAll.mockResolvedValue([]);
  mocks.userRoleFindAndCountAll.mockResolvedValue({ rows: [], count: 0 });
});

describe('staff repository', () => {
  it('stops early when there are no assignable roles or no matching users', async () => {
    await expect(listHouseStaff(5, query)).resolves.toEqual({ rows: [], total: 0 });
    expect(mocks.userFindAll).not.toHaveBeenCalled();
    expect(mocks.userRoleFindAndCountAll).not.toHaveBeenCalled();

    mocks.roleFindAll.mockResolvedValueOnce([role(1, 'house_manager')]);
    await expect(listHouseStaff(5, query)).resolves.toEqual({ rows: [], total: 0 });
    expect(mocks.userRoleFindAndCountAll).not.toHaveBeenCalled();
  });

  it('filters by role, status and search, then resolves related users and roles', async () => {
    const manager = role(1, 'house_manager');
    const caretaker = role(2, 'house_caretaker');
    const firstUser = user(7);
    const secondUser = user(8);
    mocks.roleFindAll.mockResolvedValueOnce([manager, caretaker]);
    mocks.userFindAll.mockResolvedValueOnce([firstUser, secondUser]);
    mocks.userRoleFindAndCountAll.mockResolvedValueOnce({
      count: 2,
      rows: [
        assignment({ id: 11, userId: 7, roleId: 1, grantedBy: 3 }),
        assignment({ id: 12, userId: 999, roleId: 999, grantedBy: 3 }),
      ],
    });

    const result = await listHouseStaff(5, {
      ...query,
      roleName: 'house_manager',
      status: 'active',
      search: 'alice',
    });

    expect(result).toEqual({
      total: 2,
      rows: [
        expect.objectContaining({
          id: 11,
          user: { id: 7, fullName: 'User 7' },
          role: { id: 1, name: 'house_manager', displayName: 'house_manager' },
        }),
        expect.objectContaining({ id: 12, user: null, role: null }),
      ],
    });

    expect(mocks.roleFindAll).toHaveBeenCalledWith({
      where: { name: 'house_manager', scopeType: 'house' },
      attributes: ['id', 'name', 'displayName'],
    });
    expect(mocks.userFindAll).toHaveBeenCalledWith({
      where: {
        status: 'active',
        [Op.or]: [
          { fullName: { [Op.like]: '%alice%' } },
          { phone: { [Op.like]: '%alice%' } },
          { email: { [Op.like]: '%alice%' } },
        ],
      },
      attributes: ['id', 'fullName', 'phone', 'email', 'avatarMediaId', 'status', 'createdAt'],
    });
    expect(mocks.userRoleFindAndCountAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ houseId: 5, scopeType: 'house' }),
        limit: 10,
        offset: 0,
      }),
    );
  });

  it('uses all assignable house roles when no role filter is provided and handles empty search', async () => {
    mocks.roleFindAll.mockResolvedValueOnce([role(1, 'house_manager')]);
    mocks.userFindAll.mockResolvedValueOnce([user(7)]);
    mocks.userRoleFindAndCountAll.mockResolvedValueOnce({ count: 0, rows: [] });

    await listHouseStaff(5, { ...query, search: '' });

    expect(mocks.roleFindAll).toHaveBeenCalledWith({
      where: { name: { [Op.in]: expect.any(Array) }, scopeType: 'house' },
      attributes: ['id', 'name', 'displayName'],
    });
    expect(mocks.userFindAll).toHaveBeenCalledWith(
      expect.objectContaining({ where: {} }),
    );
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
});
