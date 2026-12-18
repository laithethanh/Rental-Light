import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { ensureRoleAssignmentInTransaction } from '../../services/roleAssignment.service';
import type { RoleScopeType } from '../../models';
import { resetDatabase } from '../helpers/database';
import {
  createRoleAssignment,
  createUser,
  daysFromNow,
  findRoleId,
  insertRow,
} from '../helpers/factories';

interface AssignmentInput {
  userId: number;
  roleName: string;
  scopeType: RoleScopeType;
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
      ensure({ userId, roleName: 'tenant', scopeType: 'platform', grantedBy: null }),
    ).rejects.toMatchObject({ code: 'ROLE_SCOPE_MISMATCH' });
  });

  it('rejects assigning a role to a locked account', async () => {
    const userId = await createUser(sequelize, { status: 'locked' });

    await expect(
      ensure({
        userId,
        roleName: 'landlord',
        scopeType: 'self',
        grantedBy: null,
      }),
    ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_ACTIVE' });
  });

  it('protects the last active admin from being moved to another role', async () => {
    const userId = await createUser(sequelize);
    const adminRoleId = await findRoleId(sequelize, 'admin');
    await createRoleAssignment(sequelize, {
      userId,
      roleId: adminRoleId,
      scopeType: 'platform',
    });

    await expect(
      ensure({
        userId,
        roleName: 'landlord',
        scopeType: 'self',
        grantedBy: null,
      }),
    ).rejects.toMatchObject({ code: 'LAST_ADMIN_PROTECTED' });
  });

  it('allows moving an admin when another active admin remains', async () => {
    const userId = await createUser(sequelize);
    const otherAdminId = await createUser(sequelize);
    const adminRoleId = await findRoleId(sequelize, 'admin');
    await createRoleAssignment(sequelize, {
      userId,
      roleId: adminRoleId,
      scopeType: 'platform',
    });
    await createRoleAssignment(sequelize, {
      userId: otherAdminId,
      roleId: adminRoleId,
      scopeType: 'platform',
    });

    const result = await ensure({
      userId,
      roleName: 'landlord',
      scopeType: 'self',
      grantedBy: null,
    });

    expect(result.created).toBe(true);
  });

  it('creates a self-scoped assignment once and is idempotent', async () => {
    const userId = await createUser(sequelize);

    const first = await ensure({
      userId,
      roleName: 'landlord',
      scopeType: 'self',
      grantedBy: null,
    });
    const second = await ensure({
      userId,
      roleName: 'landlord',
      scopeType: 'self',
      grantedBy: null,
    });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.assignmentId).toBe(first.assignmentId);
  });

  it('revokes the previous role before assigning a new one', async () => {
    const userId = await createUser(sequelize);

    const first = await ensure({
      userId,
      roleName: 'tenant',
      scopeType: 'self',
      grantedBy: null,
    });
    const second = await ensure({
      userId,
      roleName: 'landlord',
      scopeType: 'self',
      grantedBy: null,
    });

    expect(second.created).toBe(true);
    expect(second.assignmentId).not.toBe(first.assignmentId);

    const active = await sequelize.query<{ total: number }>(
      'SELECT COUNT(*) AS total FROM user_roles WHERE userId = ? AND revokedAt IS NULL',
      { replacements: [userId], type: QueryTypes.SELECT },
    );

    expect(Number(active[0]?.total)).toBe(1);
  });

  it('revokes an expired assignment and creates a fresh one', async () => {
    const userId = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'landlord');

    const expiredId = await insertRow(sequelize, 'user_roles', {
      userId,
      roleId,
      scopeType: 'self',
      expiresAt: daysFromNow(-1),
      revokedAt: null,
    });

    const result = await ensure({
      userId,
      roleName: 'landlord',
      scopeType: 'self',
      grantedBy: null,
    });

    expect(result.created).toBe(true);
    expect(result.assignmentId).not.toBe(expiredId);
  });
});
