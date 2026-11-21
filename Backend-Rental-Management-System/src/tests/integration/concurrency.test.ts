import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { env } from '../../config/env';
import { deleteMyAccount } from '../../services/accountDeletion.service';
import { register } from '../../services/auth.service';
import { hashPassword } from '../../services/password.service';
import {
  createSessionWithTokens,
  rotateSessionTokens,
  type RequestContext,
} from '../../services/session.service';
import { hashOtpCode } from '../../utils/otp';
import { resetDatabase } from '../helpers/database';
import {
  createRoleAssignment,
  createUser,
  findRoleId,
  insertRow,
  toE164Phone,
} from '../helpers/factories';

type RefreshTokenRow = {
  id: number;
  replacedByTokenId: number | null;
  revokedAt: Date | null;
};

const raw = <T>(query: Promise<unknown>): Promise<T> => query as unknown as Promise<T>;

const context: RequestContext = {
  userAgent: 'vitest-agent/1.0',
  ipAddress: '10.0.0.7',
};

const PASSWORD = 'StrongPass123!';

const createOtp = async (target: string, purpose: string): Promise<string> => {
  const code = '135724';

  await insertRow(sequelize, 'otp_codes', {
    userId: null,
    target,
    channel: 'sms',
    purpose,
    codeHash: hashOtpCode(code, env.auth.otp.hashPepper),
    expiresAt: new Date(Date.now() + env.auth.otp.ttlSeconds * 1000),
    attempts: 0,
    consumedAt: null,
  });

  return code;
};

const createAdmin = async (phone: string): Promise<number> => {
  const password = await hashPassword(PASSWORD);
  const userId = await createUser(sequelize, { phone: toE164Phone(phone), password });
  const adminRoleId = await findRoleId(sequelize, 'admin');

  await createRoleAssignment(sequelize, {
    userId,
    roleId: adminRoleId,
    scopeType: 'platform',
  });

  return userId;
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('concurrent refresh rotation', () => {
  it('serializes two rotations of the same token into one success and one grace rejection', async () => {
    const userId = await createUser(sequelize);
    const issued = await createSessionWithTokens(userId, context);

    const results = await Promise.allSettled([
      rotateSessionTokens(issued.refreshToken, context, 'concurrent-attempt-aaaa'),
      rotateSessionTokens(issued.refreshToken, context, 'concurrent-attempt-bbbb'),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0]?.reason as { code?: string }).code).toBe('REFRESH_IN_GRACE');

    const tokens = await raw<[RefreshTokenRow[], unknown]>(
      sequelize.query(
        'SELECT id, replacedByTokenId, revokedAt FROM refresh_tokens ORDER BY id',
      ),
    );

    const rows = tokens[0] ?? [];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.replacedByTokenId).toBe(rows[1]?.id);
    expect(rows.filter((row) => row.replacedByTokenId === null)).toHaveLength(1);
  });
});

describe('concurrent registration', () => {
  it('creates a single account when the same OTP is redeemed twice at once', async () => {
    const phone = toE164Phone('0915000001');
    const code = await createOtp(phone, 'register');

    const results = await Promise.allSettled([
      register({
        fullName: 'Race One',
        phone,
        email: 'race-one@example.com',
        password: PASSWORD,
        otpCode: code,
        otpChannel: 'sms',
      }),
      register({
        fullName: 'Race Two',
        phone,
        email: 'race-two@example.com',
        password: PASSWORD,
        otpCode: code,
        otpChannel: 'sms',
      }),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(['OTP_INVALID', 'OTP_TOO_MANY_ATTEMPTS', 'PHONE_ALREADY_REGISTERED']).toContain(
      (rejected[0]?.reason as { code?: string }).code,
    );

    const rows = await raw<[Array<{ total: number }>, unknown]>(
      sequelize.query('SELECT COUNT(*) AS total FROM users WHERE phone = ?', {
        replacements: [phone],
      }),
    );
    expect(Number(rows[0]?.[0]?.total)).toBe(1);
  });
});

describe('concurrent administrator deletion', () => {
  it('never deletes the last active administrator', async () => {
    const firstId = await createAdmin('0915100001');
    const secondId = await createAdmin('0915100002');

    const results = await Promise.allSettled([
      deleteMyAccount(firstId, { currentPassword: PASSWORD }, context),
      deleteMyAccount(secondId, { currentPassword: PASSWORD }, context),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0]?.reason as { code?: string }).code).toBe('ACCOUNT_DELETE_BLOCKED');

    const rows = await raw<[Array<{ total: number }>, unknown]>(
      sequelize.query(
        `SELECT COUNT(*) AS total
           FROM user_roles ur
           JOIN roles r ON r.id = ur.roleId
          WHERE r.name = 'admin' AND ur.revokedAt IS NULL`,
      ),
    );
    expect(Number(rows[0]?.[0]?.total)).toBe(1);
  });
});
