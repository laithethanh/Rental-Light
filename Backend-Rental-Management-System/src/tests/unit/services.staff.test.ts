import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Transaction } from 'sequelize';
import type { UserAccessSnapshot } from '../../types/rbac';

const mocks = vi.hoisted(() => ({
  transaction: { id: 'staff-service-transaction', LOCK: { UPDATE: 'UPDATE' } },
  houseFindByPk: vi.fn(),
  roleFindByPk: vi.fn(),
  userFindByPk: vi.fn(),
  userRoleFindOne: vi.fn(),
  userRoleUpdate: vi.fn(),
  listAssignableStaffRoles: vi.fn(),
  listHouseStaff: vi.fn(),
  assignRole: vi.fn(),
  revokeRoleAssignment: vi.fn(),
  invalidateUserAccessCache: vi.fn(),
  resolveMediaUrls: vi.fn(),
  recordActivity: vi.fn(),
}));

vi.mock('../../models', () => ({
  House: { findByPk: mocks.houseFindByPk },
  Role: { findByPk: mocks.roleFindByPk },
  User: { findByPk: mocks.userFindByPk },
  UserRole: {
    findOne: mocks.userRoleFindOne,
    update: mocks.userRoleUpdate,
  },
}));

vi.mock('../../utils/transaction', () => ({
  withTransactionRetry: (callback: (transaction: unknown) => unknown) => callback(mocks.transaction),
}));

vi.mock('../../repositories/staff.repository', () => ({
  listAssignableStaffRoles: mocks.listAssignableStaffRoles,
  listHouseStaff: mocks.listHouseStaff,
}));

vi.mock('../../services/role.service', () => ({
  assignRole: mocks.assignRole,
  revokeRoleAssignment: mocks.revokeRoleAssignment,
}));

vi.mock('../../services/rbac.service', () => ({
  invalidateUserAccessCache: mocks.invalidateUserAccessCache,
}));

vi.mock('../../services/media/media.service', () => ({
  resolveMediaUrls: mocks.resolveMediaUrls,
}));

vi.mock('../../services/activityLog.service', () => ({
  recordActivity: mocks.recordActivity,
}));

import {
  addStaffToHouse,
  getAssignableStaffRoles,
  listStaffForHouse,
  removeStaffFromHouse,
  updateStaffAssignment,
} from '../../services/staff.service';

const actor = { userId: 1 } as unknown as UserAccessSnapshot;
const context = { ipAddress: '127.0.0.1', userAgent: 'vitest' };
const tx = mocks.transaction as unknown as Transaction;
const assignment = {
  id: 10,
  userId: 7,
  roleId: 2,
  houseId: 3,
  expiresAt: null,
  revokedAt: null,
};

beforeEach(() => {
  Object.values(mocks).forEach((value) => {
    if (typeof value === 'function' && 'mockReset' in value) value.mockReset();
  });
  mocks.houseFindByPk.mockResolvedValue({ id: 3, landlordId: 1 });
  mocks.roleFindByPk.mockResolvedValue({ id: 2, name: 'house_manager', scopeType: 'house' });
  mocks.userFindByPk.mockResolvedValue({ id: 7, status: 'active' });
  mocks.userRoleFindOne.mockResolvedValue(assignment);
  mocks.userRoleUpdate.mockResolvedValue([1]);
  mocks.listAssignableStaffRoles.mockResolvedValue([]);
  mocks.listHouseStaff.mockResolvedValue({ rows: [], total: 0 });
  mocks.assignRole.mockResolvedValue({ id: 10 });
  mocks.revokeRoleAssignment.mockResolvedValue(undefined);
  mocks.invalidateUserAccessCache.mockResolvedValue(undefined);
  mocks.resolveMediaUrls.mockResolvedValue(new Map());
  mocks.recordActivity.mockResolvedValue(undefined);
});

describe('staff service', () => {
  it('maps both model instances and plain role records', async () => {
    const modelRole = { get: () => ({ id: 2, name: 'house_manager' }) };
    mocks.listAssignableStaffRoles.mockResolvedValueOnce([modelRole, { id: 3, name: 'house_caretaker' }]);

    await expect(getAssignableStaffRoles()).resolves.toEqual([
      { id: 2, name: 'house_manager' },
      { id: 3, name: 'house_caretaker' },
    ]);
  });

  it('rejects an unknown house and maps staff avatars when listing a house roster', async () => {
    mocks.houseFindByPk.mockResolvedValueOnce(null);
    await expect(listStaffForHouse(3, { page: 1, limit: 10 } as never)).rejects.toMatchObject({
      code: 'HOUSE_NOT_FOUND',
    });

    mocks.houseFindByPk.mockResolvedValueOnce({ id: 3 });
    mocks.listHouseStaff.mockResolvedValueOnce({
      total: 2,
      rows: [
        {
          id: 10,
          roleId: 2,
          scopeType: 'house',
          houseId: 3,
          user: {
            id: 7,
            fullName: 'Alice',
            phone: '0900000001',
            email: null,
            avatarMediaId: 14,
            status: 'active',
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
          },
          role: { name: 'house_manager', displayName: 'Quản lý' },
        },
        {
          id: 11,
          roleId: 3,
          scopeType: 'house',
          houseId: 3,
          user: {
            id: 8,
            fullName: 'Bob',
            phone: '0900000002',
            email: null,
            avatarMediaId: null,
            status: 'active',
            createdAt: new Date('2026-01-02T00:00:00.000Z'),
          },
          role: { name: 'house_caretaker', displayName: 'Trông coi' },
        },
      ],
    });
    mocks.resolveMediaUrls.mockResolvedValueOnce(new Map([[14, 'https://media.test/avatar.jpg']]));

    const result = await listStaffForHouse(3, { page: 1, limit: 10 } as never);

    expect(mocks.resolveMediaUrls).toHaveBeenCalledWith([14]);
    expect(result.staff).toEqual([
      expect.objectContaining({ user: expect.objectContaining({ id: 7, avatar: 'https://media.test/avatar.jpg' }) }),
      expect.objectContaining({ user: expect.objectContaining({ id: 8, avatar: null }) }),
    ]);
    expect(result.total).toBe(2);
  });

  it('validates house, role, user eligibility and forwards valid staff assignments', async () => {
    mocks.houseFindByPk.mockResolvedValueOnce(null);
    await expect(addStaffToHouse(actor, 3, { userId: 7, roleId: 2 } as never, context)).rejects.toMatchObject({
      code: 'HOUSE_NOT_FOUND',
    });

    mocks.roleFindByPk.mockResolvedValueOnce(null);
    await expect(addStaffToHouse(actor, 3, { userId: 7, roleId: 99 } as never, context)).rejects.toMatchObject({
      code: 'STAFF_USER_NOT_ELIGIBLE',
    });

    mocks.roleFindByPk.mockResolvedValueOnce({ id: 2, name: 'tenant', scopeType: 'self' });
    await expect(addStaffToHouse(actor, 3, { userId: 7, roleId: 2 } as never, context)).rejects.toMatchObject({
      code: 'STAFF_USER_NOT_ELIGIBLE',
    });

    mocks.userFindByPk.mockResolvedValueOnce(null);
    await expect(addStaffToHouse(actor, 3, { userId: 99, roleId: 2 } as never, context)).rejects.toMatchObject({
      code: 'USER_NOT_FOUND',
    });

    mocks.userFindByPk.mockResolvedValueOnce({ id: 7, status: 'locked' });
    await expect(addStaffToHouse(actor, 3, { userId: 7, roleId: 2 } as never, context)).rejects.toMatchObject({
      code: 'STAFF_USER_NOT_ELIGIBLE',
    });

    mocks.userFindByPk.mockResolvedValueOnce({ id: 1, status: 'active' });
    await expect(addStaffToHouse(actor, 3, { userId: 1, roleId: 2 } as never, context)).rejects.toMatchObject({
      code: 'STAFF_USER_NOT_ELIGIBLE',
    });

    await addStaffToHouse(actor, 3, { userId: 7, roleId: 2 } as never, context);
    expect(mocks.assignRole).toHaveBeenCalledWith(
      actor,
      { userId: 7, roleId: 2, houseId: 3, expiresAt: null },
      context,
    );
  });

  it('validates assignment expiration and assignment/role existence before updating', async () => {
    await expect(
      updateStaffAssignment(1, 3, 7, 10, new Date(Date.now() - 1), context),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    mocks.userRoleFindOne.mockResolvedValueOnce(null);
    await expect(updateStaffAssignment(1, 3, 7, 10, null, context)).rejects.toMatchObject({
      code: 'ROLE_ASSIGNMENT_NOT_FOUND',
    });

    mocks.roleFindByPk.mockResolvedValueOnce(null);
    await expect(updateStaffAssignment(1, 3, 7, 10, null, context)).rejects.toMatchObject({
      code: 'ROLE_ASSIGNMENT_NOT_FOUND',
    });
  });

  it('updates a valid staff assignment, invalidates its access cache and revokes after validation', async () => {
    const expiration = new Date(Date.now() + 86_400_000);
    const result = await updateStaffAssignment(1, 3, 7, 10, expiration, context);

    expect(result).toEqual({ id: 10, userId: 7, houseId: 3, expiresAt: expiration });
    expect(mocks.userRoleFindOne).toHaveBeenNthCalledWith(2, {
      where: { id: 10, userId: 7, houseId: 3, scopeType: 'house', revokedAt: null },
      transaction: tx,
      lock: tx.LOCK.UPDATE,
    });
    expect(mocks.userRoleUpdate).toHaveBeenCalledWith(
      { expiresAt: expiration },
      { where: { id: 10, userId: 7, houseId: 3, revokedAt: null }, transaction: tx },
    );
    expect(mocks.recordActivity).toHaveBeenCalledWith(expect.objectContaining({
      actionType: 'staff.assignment.update',
      entityId: 10,
      oldData: { expiresAt: null },
      newData: { expiresAt: expiration },
    }), { transaction: tx });
    expect(mocks.invalidateUserAccessCache).toHaveBeenCalledWith(7);

    await removeStaffFromHouse(1, 3, 7, 10, context);
    expect(mocks.revokeRoleAssignment).toHaveBeenCalledWith(1, 7, 10, context);
  });
});
