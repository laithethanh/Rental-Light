import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { ensureRoleAssignmentInTransaction } from '../../services/roleAssignment.service';
import type { RoleScopeType } from '../../models';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createUser,
  daysFromNow,
  findRoleId,
  insertRow,
} from '../helpers/factories';

interface AssignmentInput {
  userId: number;
  roleName: string;
  scopeType: RoleScopeType;
  houseId?: number | null;
  grantedBy: number | null;
}

const ensure = (input: AssignmentInput) =>
  sequelize.transaction((transaction) =>
    ensureRoleAssignmentInTransaction({ ...input, transaction }),
  );

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('ensureRoleAssignmentInTransaction', () => {
  it('rejects an unknown role', async () => {
    const userId = await createUser(sequelize);

    await expect(
      ensure({ userId, roleName: 'does_not_exist', scopeType: 'self', grantedBy: null }),
    ).rejects.toMatchObject({ code: 'ROLE_NOT_FOUND' });
  });

  it('rejects a role assigned with the wrong scope', async () => {
    const userId = await createUser(sequelize);

    await expect(
      ensure({ userId, roleName: 'tenant', scopeType: 'house', grantedBy: null }),
    ).rejects.toMatchObject({ code: 'ROLE_SCOPE_MISMATCH' });
  });

  it('creates a self-scoped assignment once and is idempotent', async () => {
    const userId = await createUser(sequelize);

    const first = await ensure({
      userId,
      roleName: 'landlord_manager',
      scopeType: 'self',
      grantedBy: null,
    });
    const second = await ensure({
      userId,
      roleName: 'landlord_manager',
      scopeType: 'self',
      grantedBy: null,
    });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.assignmentId).toBe(first.assignmentId);
  });

  it('scopes a house assignment to a single house', async () => {
    const landlordId = await createUser(sequelize);
    const staffId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId);
    const otherHouseId = await createHouse(sequelize, landlordId);

    const first = await ensure({
      userId: staffId,
      roleName: 'house_manager',
      scopeType: 'house',
      houseId,
      grantedBy: landlordId,
    });
    const same = await ensure({
      userId: staffId,
      roleName: 'house_manager',
      scopeType: 'house',
      houseId,
      grantedBy: landlordId,
    });
    const other = await ensure({
      userId: staffId,
      roleName: 'house_manager',
      scopeType: 'house',
      houseId: otherHouseId,
      grantedBy: landlordId,
    });

    expect(first.created).toBe(true);
    expect(same.created).toBe(false);
    expect(other.created).toBe(true);
    expect(other.assignmentId).not.toBe(first.assignmentId);
  });

  it('revokes an expired assignment and creates a fresh one', async () => {
    const userId = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'landlord_manager');

    const expiredId = await insertRow(sequelize, 'user_roles', {
      userId,
      roleId,
      scopeType: 'self',
      houseId: null,
      expiresAt: daysFromNow(-1),
      revokedAt: null,
    });

    const result = await ensure({
      userId,
      roleName: 'landlord_manager',
      scopeType: 'self',
      grantedBy: null,
    });

    expect(result.created).toBe(true);
    expect(result.assignmentId).not.toBe(expiredId);
  });
});
