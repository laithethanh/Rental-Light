import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../../config/env';
import { sequelize } from '../../config/database';
import {
  Notification,
  RefreshToken,
  SecurityEvent,
  Session,
  User,
  type NotificationAttributes,
  type SecurityEventAttributes,
  type UserAttributes,
} from '../../models';
import {
  changePassword,
  forgotPassword,
  login,
  logout,
  logoutAll,
  refresh,
  register,
  resetPassword,
  type RegisterUserInput,
} from '../../services/auth.service';
import { CONTACT_VERIFICATION_RELATED_TYPE } from '../../services/notification.service';
import { hashPassword, verifyPassword } from '../../services/password.service';
import { createSessionWithTokens } from '../../services/session.service';
import { maskOtpTarget } from '../../utils/otp';
import { resetDatabase } from '../helpers/database';
import {
  createRoleAssignment,
  findRoleId,
  insertRow,
  updateRow,
} from '../helpers/factories';
import { createTestOtp, getTestOtp, removeTestOtp } from '../helpers/otp';

const mocks = vi.hoisted(() => ({
  sendOtpEmail: vi.fn(),
  sendOtpSms: vi.fn(),
}));

vi.mock('../../services/email/email.service', () => ({
  sendOtpEmail: mocks.sendOtpEmail,
}));

vi.mock('../../services/sms/sms.service', () => ({
  sendOtpSms: mocks.sendOtpSms,
}));

type UserRow = UserAttributes;
type EventRow = SecurityEventAttributes;

const raw = <T>(query: Promise<unknown>): Promise<T> => query as unknown as Promise<T>;

const context = { userAgent: 'vitest-agent/1.0', ipAddress: '10.1.1.1' };
const PASSWORD = 'correct-horse-battery';
const NEW_PASSWORD = 'a-brand-new-password';

let passwordHash: string;

const findUserRow = (id: number): Promise<UserRow | null> =>
  raw<UserRow | null>(User.findByPk(id, { raw: true }));

const findUserBy = async (field: 'phone' | 'email', value: string) =>
  raw<UserRow | null>(User.findOne({ where: { [field]: value }, raw: true }));

const securityEvents = (): Promise<EventRow[]> =>
  raw<EventRow[]>(SecurityEvent.findAll({ order: [['id', 'ASC']], raw: true }));

const createOtp = async (input: {
  target: string;
  channel: 'sms' | 'email';
  purpose: 'register' | 'reset_password';
  userId: number | null;
  code?: string;
  attempts?: number;
  expiresAt?: Date;
}) => createTestOtp(input);

const createVerifiedUser = async (
  overrides: {
    phone?: string;
    email?: string;
    emailVerified?: boolean;
    phoneVerified?: boolean;
    status?: 'active' | 'locked';
  } = {},
): Promise<number> => {
  const userId = await insertRow(sequelize, 'users', {
    fullName: 'Nguyen Van Test',
    phone: overrides.phone ?? '0901234567',
    email: overrides.email ?? 'auth-user@example.com',
    password: passwordHash,
    status: overrides.status ?? 'active',
    phoneVerifiedAt:
      overrides.phoneVerified === false ? null : new Date(Date.now() - 86_400_000),
    emailVerifiedAt:
      overrides.emailVerified === false ? null : new Date(Date.now() - 86_400_000),
    failedLoginCount: 0,
  });

  return userId;
};

const assignRole = async (
  userId: number,
  roleName: 'admin' | 'landlord' | 'tenant',
  scopeType: 'self' | 'platform' = 'self',
): Promise<void> => {
  const roleId = await findRoleId(sequelize, roleName);
  await createRoleAssignment(sequelize, { userId, roleId, scopeType });
};

const assignTenant = (userId: number): Promise<void> => assignRole(userId, 'tenant');

const registerInput = (overrides: Partial<RegisterUserInput> = {}): RegisterUserInput => ({
  fullName: 'Tran Thi Dang Ky',
  phone: '0912345678',
  email: 'register@example.com',
  password: NEW_PASSWORD,
  otpCode: '123456',
  otpChannel: 'sms',
  ...overrides,
});

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase(sequelize);
  mocks.sendOtpEmail.mockReset();
  mocks.sendOtpSms.mockReset();
  mocks.sendOtpEmail.mockResolvedValue(undefined);
  mocks.sendOtpSms.mockResolvedValue(undefined);
});

afterAll(async () => {
  await sequelize.close();
});

describe('register', () => {
  it('creates an active user, assigns the tenant role and consumes the OTP', async () => {
    const input = registerInput();
    await createOtp({
      target: input.phone,
      channel: 'sms',
      purpose: 'register',
      userId: null,
    });

    const result = await register(input);
    const user = await findUserBy('phone', input.phone);
    const roles = await sequelize.query<{ name: string }>(
      'SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.roleId WHERE ur.userId = ?',
      { replacements: [result.user.id], type: QueryTypes.SELECT },
    );
    const activity = await sequelize.query<{ actionType: string }>(
      'SELECT actionType FROM activity_logs WHERE userId = ?',
      { replacements: [result.user.id], type: QueryTypes.SELECT },
    );
    const notifications = await raw<NotificationAttributes[]>(
      Notification.findAll({ where: { userId: result.user.id }, raw: true }),
    );

    expect(result.user).toMatchObject({ phone: input.phone, email: input.email });
    expect(result.roles).toEqual(['tenant']);
    expect(user?.status).toBe('active');
    expect(user?.phoneVerifiedAt).toBeInstanceOf(Date);
    expect(user?.emailVerifiedAt).toBeNull();
    expect(await verifyPassword(user?.password ?? '', NEW_PASSWORD)).toBe(true);
    expect(roles.map((role) => role.name)).toEqual(['tenant']);
    expect(activity.map((log) => log.actionType)).toEqual(['role.assign']);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      type: 'system',
      title: 'Xác minh thông tin liên hệ',
      relatedType: CONTACT_VERIFICATION_RELATED_TYPE,
      relatedId: result.user.id,
    });
    expect(notifications[0]?.isRead).toBeFalsy();

    expect(await getTestOtp({
      userId: null,
      target: input.phone,
      channel: 'sms',
      purpose: 'register',
    })).toBeNull();
  });

  it('marks the email verified when the OTP was sent by email', async () => {
    const input = registerInput({ otpChannel: 'email' });
    await createOtp({
      target: input.email,
      channel: 'email',
      purpose: 'register',
      userId: null,
    });

    const result = await register(input);
    const user = await findUserRow(result.user.id);

    expect(user?.emailVerifiedAt).toBeInstanceOf(Date);
    expect(user?.phoneVerifiedAt).toBeNull();
  });

  it('rejects an OTP already consumed', async () => {
    const input = registerInput();
    const consumed = await createOtp({
      target: input.phone,
      channel: 'sms',
      purpose: 'register',
      userId: null,
    });
    await removeTestOtp(consumed);

    await expect(register(input)).rejects.toMatchObject({ code: 'OTP_INVALID' });
    expect(await User.count()).toBe(0);
  });

  it('rejects an expired OTP', async () => {
    const input = registerInput();
    await createOtp({
      target: input.phone,
      channel: 'sms',
      purpose: 'register',
      userId: null,
      expiresAt: new Date(Date.now() - 1_000),
    });

    await expect(register(input)).rejects.toMatchObject({ code: 'OTP_EXPIRED' });
  });

  it('rejects an OTP issued for another target', async () => {
    const input = registerInput();
    await createOtp({
      target: '0999999999',
      channel: 'sms',
      purpose: 'register',
      userId: null,
    });

    await expect(register(input)).rejects.toMatchObject({ code: 'OTP_INVALID' });
  });

  it('increments the attempt counter and commits it on a wrong code', async () => {
    const input = registerInput({ otpCode: '000000' });
    await createOtp({
      target: input.phone,
      channel: 'sms',
      purpose: 'register',
      userId: null,
    });

    await expect(register(input)).rejects.toMatchObject({ code: 'OTP_INVALID' });

    const otp = await getTestOtp({
      userId: null,
      target: input.phone,
      channel: 'sms',
      purpose: 'register',
    });
    expect(otp?.attempts).toBe(1);
    expect(await User.count()).toBe(0);
  });

  it('reports too many attempts when the last one is used', async () => {
    const input = registerInput({ otpCode: '000000' });
    await createOtp({
      target: input.phone,
      channel: 'sms',
      purpose: 'register',
      userId: null,
      attempts: env.auth.otp.maxAttempts - 1,
    });

    await expect(register(input)).rejects.toMatchObject({
      code: 'OTP_TOO_MANY_ATTEMPTS',
    });

    const otp = await getTestOtp({
      userId: null,
      target: input.phone,
      channel: 'sms',
      purpose: 'register',
    });
    expect(otp?.attempts).toBe(env.auth.otp.maxAttempts);
  });

  it('rejects an already registered phone', async () => {
    const input = registerInput();
    await createVerifiedUser({ phone: input.phone });
    await createOtp({
      target: input.phone,
      channel: 'sms',
      purpose: 'register',
      userId: null,
    });

    await expect(register(input)).rejects.toMatchObject({
      code: 'PHONE_ALREADY_REGISTERED',
    });
  });

  it('rejects an already registered email', async () => {
    const input = registerInput();
    await createVerifiedUser({ phone: '0980000000', email: input.email });
    await createOtp({
      target: input.phone,
      channel: 'sms',
      purpose: 'register',
      userId: null,
    });

    await expect(register(input)).rejects.toMatchObject({
      code: 'EMAIL_ALREADY_REGISTERED',
    });
  });
});

describe('login', () => {
  it('issues tokens and resets the failure counters', async () => {
    const userId = await createVerifiedUser();
    await assignTenant(userId);
    await updateRow(sequelize, 'users', userId, {
      failedLoginCount: 3,
      lastLoginAt: null,
    });

    const result = await login(
      { identifier: '0901234567', identifierType: 'phone', password: PASSWORD },
      context,
    );

    const user = await findUserRow(userId);
    const events = await securityEvents();

    expect(result.roles).toEqual(['tenant']);
    expect(result.tokens.sessionId).toBeGreaterThan(0);
    expect(result.user).toMatchObject({ id: userId, phone: '0901234567' });
    expect(user?.failedLoginCount).toBe(0);
    expect(user?.lockedUntil).toBeNull();
    expect(user?.lastLoginAt).toBeInstanceOf(Date);
    expect(await Session.count({ where: { userId } })).toBe(1);
    expect(events.map((event) => event.type)).toEqual(['login']);
  });

  it('accepts an email identifier', async () => {
    await createVerifiedUser({ email: 'mail-login@example.com' });

    const result = await login(
      {
        identifier: 'mail-login@example.com',
        identifierType: 'email',
        password: PASSWORD,
      },
      context,
    );

    expect(result.user.email).toBe('mail-login@example.com');
  });

  it('rejects an unknown identifier and records a masked failure', async () => {
    await expect(
      login(
        { identifier: '0901111111', identifierType: 'phone', password: PASSWORD },
        context,
      ),
    ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });

    const events = await securityEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'login_failed', userId: null });
    expect(events[0]?.detail).toMatchObject({
      reason: 'unknown_identifier',
      identifier: maskOtpTarget('sms', '0901111111'),
    });
    expect(JSON.stringify(events[0]?.detail)).not.toContain('0901111111');
  });

  it('increments failedLoginCount on a wrong password', async () => {
    const userId = await createVerifiedUser();

    await expect(
      login(
        { identifier: '0901234567', identifierType: 'phone', password: 'wrong-pass' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });

    const user = await findUserRow(userId);
    const events = await securityEvents();
    expect(user?.failedLoginCount).toBe(1);
    expect(user?.lockedUntil).toBeNull();
    expect(events[0]).toMatchObject({ type: 'login_failed', userId });
    expect(events[0]?.detail).toMatchObject({ reason: 'invalid_password' });
  });

  it('temporarily locks the account at the configured threshold', async () => {
    const userId = await createVerifiedUser();
    await updateRow(sequelize, 'users', userId, {
      failedLoginCount: env.auth.loginLock.maxFailedAttempts - 1,
    });
    const before = Date.now();

    await expect(
      login(
        { identifier: '0901234567', identifierType: 'phone', password: 'wrong-pass' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });

    const user = await findUserRow(userId);
    const events = await securityEvents();

    expect(user?.failedLoginCount).toBe(0);
    expect(user?.lockedUntil?.getTime() ?? 0).toBeGreaterThanOrEqual(
      before + (env.auth.loginLock.lockMinutes * 60 * 1000) - 5_000,
    );
    expect(events[0]?.detail).toMatchObject({ reason: 'temporary_lock' });
  });

  it('does not extend the temporary lock when already locked', async () => {
    const userId = await createVerifiedUser();
    const lockedUntil = new Date(Date.now() + 10 * 60 * 1000);
    await updateRow(sequelize, 'users', userId, { lockedUntil, failedLoginCount: 0 });

    await expect(
      login(
        { identifier: '0901234567', identifierType: 'phone', password: 'wrong-pass' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });

    const user = await findUserRow(userId);
    const events = await securityEvents();
    expect(Math.floor((user?.lockedUntil?.getTime() ?? 0) / 1000)).toBe(
      Math.floor(lockedUntil.getTime() / 1000),
    );
    expect(user?.failedLoginCount).toBe(0);
    expect(events[0]?.detail).toMatchObject({ reason: 'invalid_password_locked' });
  });

  it('lets the correct password through a temporary lock', async () => {
    const userId = await createVerifiedUser();
    await updateRow(sequelize, 'users', userId, {
      lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
    });

    const result = await login(
      { identifier: '0901234567', identifierType: 'phone', password: PASSWORD },
      context,
    );
    const user = await findUserRow(userId);

    expect(result.tokens.sessionId).toBeGreaterThan(0);
    expect(user?.lockedUntil).toBeNull();
  });

  it('rejects a locked account even with the right password', async () => {
    await createVerifiedUser({ status: 'locked' });

    await expect(
      login(
        { identifier: '0901234567', identifierType: 'phone', password: PASSWORD },
        context,
      ),
    ).rejects.toMatchObject({ code: 'AUTH_ACCOUNT_LOCKED' });

    const events = await securityEvents();
    expect(events[0]?.detail).toMatchObject({ reason: 'account_locked' });
    expect(await Session.count()).toBe(0);
  });
});

describe('forgotPassword', () => {
  it('sends a reset OTP for an active account with a verified identifier', async () => {
    const userId = await createVerifiedUser({ email: 'reset@example.com' });

    const result = await forgotPassword({
      identifier: 'reset@example.com',
      identifierType: 'email',
    });

    expect(result).toEqual({
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
    });
    expect(mocks.sendOtpEmail).toHaveBeenCalledTimes(1);
    expect(await getTestOtp({
      userId,
      target: 'reset@example.com',
      channel: 'email',
      purpose: 'reset_password',
    })).toMatchObject({ userId, purpose: 'reset_password' });
  });

  it('echoes the dev OTP code when resetting by SMS through the console provider', async () => {
    const userId = await createVerifiedUser({
      phone: '0901234567',
      email: 'reset-phone@example.com',
    });

    const result = await forgotPassword({
      identifier: '0901234567',
      identifierType: 'phone',
    });
    const sentCode = String(mocks.sendOtpSms.mock.calls.at(-1)?.[1]);

    expect(result).toEqual({
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
      devCode: sentCode,
    });
    expect(mocks.sendOtpSms).toHaveBeenCalledTimes(1);
    expect(mocks.sendOtpEmail).not.toHaveBeenCalled();
    expect(await getTestOtp({
      userId,
      target: '0901234567',
      channel: 'sms',
      purpose: 'reset_password',
    })).toMatchObject({ userId, purpose: 'reset_password' });
  });

  it('does not reveal unknown identifiers', async () => {
    await expect(
      forgotPassword({ identifier: 'nobody@example.com', identifierType: 'email' }),
    ).resolves.toBeDefined();

    expect(mocks.sendOtpEmail).not.toHaveBeenCalled();
    expect(await getTestOtp({
      userId: 0,
      target: 'nobody@example.com',
      channel: 'email',
      purpose: 'reset_password',
    })).toBeNull();
  });

  it('skips unverified identifiers and inactive accounts', async () => {
    await createVerifiedUser({ email: 'unverified@example.com', emailVerified: false });
    await createVerifiedUser({
      phone: '0987654321',
      email: 'locked@example.com',
      status: 'locked',
    });

    await expect(
      forgotPassword({ identifier: 'unverified@example.com', identifierType: 'email' }),
    ).resolves.toBeDefined();
    await expect(
      forgotPassword({ identifier: 'locked@example.com', identifierType: 'email' }),
    ).resolves.toBeDefined();

    expect(mocks.sendOtpEmail).not.toHaveBeenCalled();
  });

  it('sends a reset OTP only when the account portal matches the client app', async () => {
    const userId = await createVerifiedUser({ email: 'tenant-reset@example.com' });
    await assignTenant(userId);

    await forgotPassword(
      { identifier: 'tenant-reset@example.com', identifierType: 'email' },
      'tenant',
    );

    expect(mocks.sendOtpEmail).toHaveBeenCalledTimes(1);
    expect(await getTestOtp({
      userId,
      target: 'tenant-reset@example.com',
      channel: 'email',
      purpose: 'reset_password',
    })).toMatchObject({ userId, purpose: 'reset_password' });
  });

  it('skips the reset OTP when the client app does not match the account portal', async () => {
    const userId = await createVerifiedUser({ email: 'landlord-reset@example.com' });
    await assignRole(userId, 'landlord');

    await expect(
      forgotPassword(
        { identifier: 'landlord-reset@example.com', identifierType: 'email' },
        'tenant',
      ),
    ).resolves.toEqual({
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
    });

    expect(mocks.sendOtpEmail).not.toHaveBeenCalled();
    expect(await getTestOtp({
      userId,
      target: 'landlord-reset@example.com',
      channel: 'email',
      purpose: 'reset_password',
    })).toBeNull();
  });

  it('does not send an admin reset OTP from the tenant or landlord portals', async () => {
    const userId = await createVerifiedUser({ email: 'admin-reset@example.com' });
    await assignRole(userId, 'admin', 'platform');

    await forgotPassword(
      { identifier: 'admin-reset@example.com', identifierType: 'email' },
      'tenant',
    );
    await forgotPassword(
      { identifier: 'admin-reset@example.com', identifierType: 'email' },
      'landlord',
    );

    expect(mocks.sendOtpEmail).not.toHaveBeenCalled();
  });

  it('swallows delivery failures without logging sensitive provider details', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await createVerifiedUser({ email: 'fail@example.com' });
    mocks.sendOtpEmail.mockRejectedValueOnce(
      new Error('smtp down', { cause: 'reset otp 987654 api-key-value' }),
    );

    await expect(
      forgotPassword({ identifier: 'fail@example.com', identifierType: 'email' }),
    ).resolves.toMatchObject({ expiresIn: env.auth.otp.ttlSeconds });

    const logged = errorSpy.mock.calls.flat().join(' ');
    expect(logged).not.toContain('987654');
    expect(logged).not.toContain('api-key-value');
    errorSpy.mockRestore();
  });
});

describe('resetPassword', () => {
  it('changes the password, consumes the OTP and revokes sessions', async () => {
    const userId = await createVerifiedUser({ email: 'reset@example.com' });
    const issued = await createSessionWithTokens(userId, context);
    await createOtp({
      target: 'reset@example.com',
      channel: 'email',
      purpose: 'reset_password',
      userId,
    });

    await resetPassword(
      {
        identifier: 'reset@example.com',
        identifierType: 'email',
        otpCode: '123456',
        newPassword: NEW_PASSWORD,
      },
      context,
    );

    const user = await findUserRow(userId);
    const otp = await getTestOtp({
      userId,
      target: 'reset@example.com',
      channel: 'email',
      purpose: 'reset_password',
    });
    const session = await raw<{ revokedAt: Date | null } | null>(
      Session.findByPk(issued.sessionId, { raw: true }),
    );

    expect(await verifyPassword(user?.password ?? '', NEW_PASSWORD)).toBe(true);
    expect(await verifyPassword(user?.password ?? '', PASSWORD)).toBe(false);
    expect(otp).toBeNull();
    expect(session?.revokedAt).toBeInstanceOf(Date);
    expect(await RefreshToken.count({ where: { revokedAt: null } })).toBe(0);
  });

  it('rejects an invalid code and increments attempts', async () => {
    const userId = await createVerifiedUser({ email: 'reset@example.com' });
    await createOtp({
      target: 'reset@example.com',
      channel: 'email',
      purpose: 'reset_password',
      userId,
    });

    await expect(
      resetPassword(
        {
          identifier: 'reset@example.com',
          identifierType: 'email',
          otpCode: '999999',
          newPassword: NEW_PASSWORD,
        },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OTP_INVALID' });

    const otp = await getTestOtp({
      userId,
      target: 'reset@example.com',
      channel: 'email',
      purpose: 'reset_password',
    });
    expect(otp?.attempts).toBe(1);
  });

  it('rejects the last wrong attempt with too many attempts', async () => {
    const userId = await createVerifiedUser({ email: 'reset@example.com' });
    await createOtp({
      target: 'reset@example.com',
      channel: 'email',
      purpose: 'reset_password',
      userId,
      attempts: env.auth.otp.maxAttempts - 1,
    });

    await expect(
      resetPassword(
        {
          identifier: 'reset@example.com',
          identifierType: 'email',
          otpCode: '999999',
          newPassword: NEW_PASSWORD,
        },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OTP_TOO_MANY_ATTEMPTS' });
  });

  it('rejects unverified identifiers and unknown accounts as OTP_INVALID', async () => {
    const userId = await createVerifiedUser({
      phone: '0977777777',
      email: 'unverified@example.com',
      emailVerified: false,
    });
    await createOtp({
      target: 'unverified@example.com',
      channel: 'email',
      purpose: 'reset_password',
      userId,
    });

    await expect(
      resetPassword(
        {
          identifier: 'unverified@example.com',
          identifierType: 'email',
          otpCode: '123456',
          newPassword: NEW_PASSWORD,
        },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OTP_INVALID' });

    await expect(
      resetPassword(
        {
          identifier: 'ghost@example.com',
          identifierType: 'email',
          otpCode: '123456',
          newPassword: NEW_PASSWORD,
        },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OTP_INVALID' });

    expect(mocks.sendOtpEmail).not.toHaveBeenCalled();
  });

  it('refuses to reuse the current password', async () => {
    const userId = await createVerifiedUser({ email: 'reset@example.com' });
    await createOtp({
      target: 'reset@example.com',
      channel: 'email',
      purpose: 'reset_password',
      userId,
    });

    await expect(
      resetPassword(
        {
          identifier: 'reset@example.com',
          identifierType: 'email',
          otpCode: '123456',
          newPassword: PASSWORD,
        },
        context,
      ),
    ).rejects.toMatchObject({ code: 'PASSWORD_UNCHANGED' });
  });

  it('refuses inactive accounts even with a valid OTP', async () => {
    const userId = await createVerifiedUser({
      email: 'locked@example.com',
      status: 'locked',
    });
    await createOtp({
      target: 'locked@example.com',
      channel: 'email',
      purpose: 'reset_password',
      userId,
    });

    await expect(
      resetPassword(
        {
          identifier: 'locked@example.com',
          identifierType: 'email',
          otpCode: '123456',
          newPassword: NEW_PASSWORD,
        },
        context,
      ),
    ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_ACTIVE' });
  });
});

describe('changePassword', () => {
  it('rotates the password and revokes the other sessions only', async () => {
    const userId = await createVerifiedUser();
    const current = await createSessionWithTokens(userId, context);
    const other = await createSessionWithTokens(userId, context);
    const auth = { userId, sessionId: current.sessionId, tokenId: 'token' };

    const result = await changePassword(
      auth,
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
      context,
    );

    const user = await findUserRow(userId);
    const currentRow = await raw<{ revokedAt: Date | null } | null>(
      Session.findByPk(current.sessionId, { raw: true }),
    );
    const otherRow = await raw<{ revokedAt: Date | null; revokeReason: string | null } | null>(
      Session.findByPk(other.sessionId, { raw: true }),
    );

    expect(result.revokedSessions).toBe(1);
    expect(await verifyPassword(user?.password ?? '', NEW_PASSWORD)).toBe(true);
    expect(currentRow?.revokedAt).toBeNull();
    expect(otherRow?.revokedAt).toBeInstanceOf(Date);
    expect(otherRow?.revokeReason).toBe('password_change');
  });

  it('rejects a wrong current password', async () => {
    const userId = await createVerifiedUser();
    const issued = await createSessionWithTokens(userId, context);

    await expect(
      changePassword(
        { userId, sessionId: issued.sessionId, tokenId: 'token' },
        { currentPassword: 'nope', newPassword: NEW_PASSWORD },
        context,
      ),
    ).rejects.toMatchObject({ code: 'PASSWORD_INCORRECT' });
  });

  it('rejects reusing the current password', async () => {
    const userId = await createVerifiedUser();
    const issued = await createSessionWithTokens(userId, context);

    await expect(
      changePassword(
        { userId, sessionId: issued.sessionId, tokenId: 'token' },
        { currentPassword: PASSWORD, newPassword: PASSWORD },
        context,
      ),
    ).rejects.toMatchObject({ code: 'PASSWORD_UNCHANGED' });
  });

  it('refuses inactive accounts after validating the password', async () => {
    const userId = await createVerifiedUser({ status: 'locked' });
    const issued = await createSessionWithTokens(userId, context);

    await expect(
      changePassword(
        { userId, sessionId: issued.sessionId, tokenId: 'token' },
        { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
        context,
      ),
    ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_ACTIVE' });
  });
});

describe('refresh, logout and logoutAll', () => {
  it('rejects a missing refresh token', async () => {
    await expect(refresh(undefined, context, null)).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_INVALID',
    });
    await expect(refresh('', context, null)).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_INVALID',
    });
  });

  it('delegates rotation to the session service', async () => {
    const userId = await createVerifiedUser();
    const issued = await createSessionWithTokens(userId, context);

    const rotated = await refresh(issued.refreshToken, context, null);

    expect(rotated.refreshToken).not.toBe(issued.refreshToken);
    expect(rotated.sessionId).toBe(issued.sessionId);
  });

  it('logs out only the current session', async () => {
    const userId = await createVerifiedUser();
    const current = await createSessionWithTokens(userId, context);
    const other = await createSessionWithTokens(userId, context);

    await logout({ userId, sessionId: current.sessionId, tokenId: 'token' }, context);

    const currentRow = await raw<{ revokedAt: Date | null } | null>(
      Session.findByPk(current.sessionId, { raw: true }),
    );
    const otherRow = await raw<{ revokedAt: Date | null } | null>(
      Session.findByPk(other.sessionId, { raw: true }),
    );

    expect(currentRow?.revokedAt).toBeInstanceOf(Date);
    expect(otherRow?.revokedAt).toBeNull();
  });

  it('logs out every session', async () => {
    const userId = await createVerifiedUser();
    await createSessionWithTokens(userId, context);
    await createSessionWithTokens(userId, context);

    await expect(logoutAll(userId, context)).resolves.toBe(2);
    expect(await Session.count({ where: { userId, revokedAt: null } })).toBe(0);
  });
});
