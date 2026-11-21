import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { env } from '../../config/env';
import { updateUserStatus } from '../../services/adminUser.service';
import { confirmContactChange } from '../../services/contactChange.service';
import { hashPassword } from '../../services/password.service';
import { clearAccessCache, getAccessSnapshot } from '../../services/rbac.service';
import { assignRole, revokeRoleAssignment } from '../../services/role.service';
import type { RequestContext } from '../../services/session.service';
import { hashOtpCode } from '../../utils/otp';
import { resetDatabase } from '../helpers/database';
import {
  createRoleAssignment,
  createUser,
  findRoleId,
  insertRow,
  toE164Phone,
} from '../helpers/factories';

type UserState = {
  status: string;
  statusBeforeLock: string | null;
  lockedUntil: Date | null;
  failedLoginCount: number;
};

const PASSWORD = 'StrongPass123!';
const context: RequestContext = {
  userAgent: 'vitest-agent/1.0',
  ipAddress: '10.0.0.8',
};

const select = <T>(sql: string, replacements: unknown[] = []): Promise<T[]> =>
  sequelize.query(sql, { replacements, type: QueryTypes.SELECT }) as unknown as Promise<T[]>;

const rejectedCodes = (results: PromiseSettledResult<unknown>[]): string[] =>
  results
    .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
    .map((result) => (result.reason as { code?: string }).code ?? '');

const snapshotOf = async (userId: number) => {
  clearAccessCache();
  return getAccessSnapshot(userId);
};

const createAdmin = async (phone: string): Promise<number> => {
  const password = await hashPassword(PASSWORD);
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password,
  });
  const adminRoleId = await findRoleId(sequelize, 'admin');

  await createRoleAssignment(sequelize, {
    userId,
    roleId: adminRoleId,
    scopeType: 'platform',
  });

  return userId;
};

const createOtp = async (
  userId: number,
  target: string,
  channel: 'sms' | 'email',
  purpose: 'change_email' | 'change_phone',
): Promise<string> => {
  const code = '246810';

  await insertRow(sequelize, 'otp_codes', {
    userId,
    target,
    channel,
    purpose,
    codeHash: hashOtpCode(code, env.auth.otp.hashPepper),
    expiresAt: new Date(Date.now() + env.auth.otp.ttlSeconds * 1000),
    attempts: 0,
    consumedAt: null,
  });

  return code;
};

const countRows = async (sql: string, replacements: unknown[] = []): Promise<number> => {
  const rows = await select<{ total: number }>(sql, replacements);
  return Number(rows[0]?.total ?? 0);
};

beforeEach(async () => {
  await resetDatabase(sequelize);
  clearAccessCache();
});

afterAll(async () => {
  await sequelize.close();
});

describe('concurrent role assignment', () => {
  it('creates only one active assignment when two admins grant the same role', async () => {
    const firstAdmin = await createAdmin('0915300001');
    const secondAdmin = await createAdmin('0915300002');
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');

    const results = await Promise.allSettled([
      assignRole(await snapshotOf(firstAdmin), { userId: target, roleId }, context),
      assignRole(await snapshotOf(secondAdmin), { userId: target, roleId }, context),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(rejectedCodes(results)).toEqual(['ROLE_ALREADY_ASSIGNED']);
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM user_roles WHERE userId = ? AND roleId = ? AND revokedAt IS NULL',
        [target, roleId],
      ),
    ).toBe(1);
  });

  it('lets only one of two simultaneous revokes succeed', async () => {
    const actor = await createAdmin('0915300003');
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');
    const assignmentId = await createRoleAssignment(sequelize, {
      userId: target,
      roleId,
      scopeType: 'self',
    });

    const results = await Promise.allSettled([
      revokeRoleAssignment(actor, target, assignmentId, context),
      revokeRoleAssignment(actor, target, assignmentId, context),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(['ROLE_ASSIGNMENT_NOT_FOUND', 'STATE_CONFLICT']).toContain(
      rejectedCodes(results)[0],
    );
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM user_roles WHERE id = ? AND revokedAt IS NOT NULL',
        [assignmentId],
      ),
    ).toBe(1);
    expect(
      await countRows(
        "SELECT COUNT(*) AS total FROM activity_logs WHERE actionType = 'role.revoke' AND entityId = ?",
        [assignmentId],
      ),
    ).toBe(1);
  });
});

describe('concurrent account status changes', () => {
  it('keeps a consistent state when two requests lock the same account', async () => {
    const actor = await createUser(sequelize);
    const target = await createUser(sequelize);

    const results = await Promise.allSettled([
      updateUserStatus(actor, target, { status: 'locked' }, context),
      updateUserStatus(actor, target, { status: 'locked' }, context),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(2);
    const state = await select<UserState>(
      'SELECT status, statusBeforeLock, lockedUntil, failedLoginCount FROM users WHERE id = ?',
      [target],
    );

    expect(state[0]?.status).toBe('locked');
    expect(state[0]?.statusBeforeLock).toBe('active');
    expect(
      await countRows(
        "SELECT COUNT(*) AS total FROM activity_logs WHERE actionType = 'account.status_change' AND entityId = ?",
        [target],
      ),
    ).toBe(1);
  });

  it('never leaves an invalid state when lock and unlock race', async () => {
    const actor = await createUser(sequelize);
    const target = await createUser(sequelize);

    const results = await Promise.allSettled([
      updateUserStatus(actor, target, { status: 'locked' }, context),
      updateUserStatus(actor, target, { status: 'active' }, context),
    ]);

    expect(rejectedCodes(results)).toEqual([]);
    const state = await select<UserState>(
      'SELECT status, statusBeforeLock, lockedUntil, failedLoginCount FROM users WHERE id = ?',
      [target],
    );

    expect(['active', 'locked']).toContain(state[0]?.status);

    if (state[0]?.status === 'locked') {
      expect(state[0].statusBeforeLock).toBe('active');
    } else {
      expect(state[0]?.statusBeforeLock).toBeNull();
      expect(state[0]?.lockedUntil).toBeNull();
      expect(state[0]?.failedLoginCount).toBe(0);
    }

    const logs = await select<{ actionType: string }>(
      "SELECT actionType FROM activity_logs WHERE entityType = 'user' AND entityId = ?",
      [target],
    );
    expect(logs.length).toBeGreaterThanOrEqual(1);
    expect(logs.length).toBeLessThanOrEqual(2);
    expect(logs.every((log) => log.actionType === 'account.status_change')).toBe(true);
  });
});

describe('concurrent contact confirmation', () => {
  it('assigns a shared new email to only one user', async () => {
    const firstUser = await createUser(sequelize, { email: 'first-old@example.com' });
    const secondUser = await createUser(sequelize, { email: 'second-old@example.com' });
    const sharedEmail = 'shared-new@example.com';
    const firstCode = await createOtp(firstUser, sharedEmail, 'email', 'change_email');
    const secondCode = await createOtp(secondUser, sharedEmail, 'email', 'change_email');

    const results = await Promise.allSettled([
      confirmContactChange(
        firstUser,
        { channel: 'email', target: sharedEmail, otpCode: firstCode },
        context,
      ),
      confirmContactChange(
        secondUser,
        { channel: 'email', target: sharedEmail, otpCode: secondCode },
        context,
      ),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(rejectedCodes(results)).toEqual(['EMAIL_ALREADY_REGISTERED']);

    const winnerIndex = results.findIndex((result) => result.status === 'fulfilled');
    const winnerId = [firstUser, secondUser][winnerIndex];
    const owners = await select<{ id: number }>(
      'SELECT id FROM users WHERE email = ?',
      [sharedEmail],
    );

    expect(owners).toHaveLength(1);
    expect(owners[0]?.id).toBe(winnerId);
    expect(
      await countRows("SELECT COUNT(*) AS total FROM activity_logs WHERE actionType = 'contact_changed'"),
    ).toBe(1);
  });

  it('allows only one redemption of the same contact-change OTP', async () => {
    const userId = await createUser(sequelize, { email: 'before@example.com' });
    const newEmail = 'after@example.com';
    const code = await createOtp(userId, newEmail, 'email', 'change_email');

    const results = await Promise.allSettled([
      confirmContactChange(
        userId,
        { channel: 'email', target: newEmail, otpCode: code },
        context,
      ),
      confirmContactChange(
        userId,
        { channel: 'email', target: newEmail, otpCode: code },
        context,
      ),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(rejectedCodes(results)).toEqual(['OTP_INVALID']);

    const rows = await select<{ email: string }>('SELECT email FROM users WHERE id = ?', [userId]);
    expect(rows[0]?.email).toBe(newEmail);

    const otpRows = await select<{ consumedAt: Date | null }>(
      'SELECT consumedAt FROM otp_codes WHERE userId = ? AND target = ?',
      [userId, newEmail],
    );
    expect(otpRows[0]?.consumedAt).not.toBeNull();
    expect(
      await countRows(
        "SELECT COUNT(*) AS total FROM activity_logs WHERE actionType = 'contact_changed' AND entityId = ?",
        [userId],
      ),
    ).toBe(1);
  });
});
