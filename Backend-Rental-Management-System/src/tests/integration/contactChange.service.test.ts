import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../../config/env';
import { sequelize } from '../../config/database';
import { OtpCode, User, type UserAttributes } from '../../models';
import {
  confirmContactChange,
  requestContactChangeOtp,
} from '../../services/contactChange.service';
import { hashPassword } from '../../services/password.service';
import { hashOtpCode, maskOtpTarget } from '../../utils/otp';
import { resetDatabase } from '../helpers/database';
import { insertRow, nextSequence, updateRow } from '../helpers/factories';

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

const raw = <T>(query: Promise<unknown>): Promise<T> => query as unknown as Promise<T>;

const context = { userAgent: 'vitest-agent/1.0', ipAddress: '10.3.3.3' };
const PASSWORD = 'contact-change-password';
let passwordHash: string;

const findUser = (id: number): Promise<UserRow | null> =>
  raw<UserRow | null>(User.findByPk(id, { raw: true }));

const createOtp = async (input: {
  userId: number;
  target: string;
  channel: 'sms' | 'email';
  purpose: string;
  code?: string;
  attempts?: number;
  expiresAt?: Date;
}): Promise<number> =>
  insertRow(sequelize, 'otp_codes', {
    userId: input.userId,
    target: input.target,
    channel: input.channel,
    purpose: input.purpose,
    codeHash: hashOtpCode(input.code ?? '123456', env.auth.otp.hashPepper),
    attempts: input.attempts ?? 0,
    expiresAt: input.expiresAt ?? new Date(Date.now() + env.auth.otp.ttlSeconds * 1000),
    consumedAt: null,
  });

const createUserRow = async (overrides: {
  phone?: string;
  email?: string;
  status?: 'active' | 'locked';
  emailVerified?: boolean;
} = {}): Promise<number> =>
  insertRow(sequelize, 'users', {
    fullName: 'Contact Tester',
    phone: overrides.phone ?? `090${String(nextSequence()).padStart(8, '0').slice(-8)}`,
    email: overrides.email ?? `contact${nextSequence()}@example.com`,
    password: passwordHash,
    status: overrides.status ?? 'active',
    phoneVerifiedAt: new Date(),
    emailVerifiedAt: overrides.emailVerified === false ? null : new Date(),
  });

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase(sequelize);
  mocks.sendOtpSms.mockReset();
  mocks.sendOtpEmail.mockReset();
  mocks.sendOtpSms.mockResolvedValue(undefined);
  mocks.sendOtpEmail.mockResolvedValue(undefined);
});

afterAll(async () => {
  await sequelize.close();
});

describe('requestContactChangeOtp', () => {
  it('sends an SMS code for a new phone number', async () => {
    const userId = await createUserRow();

    const result = await requestContactChangeOtp(userId, {
      channel: 'sms',
      target: '0909999888',
      currentPassword: PASSWORD,
    });

    const rows = await raw<{ userId: number; purpose: string; channel: string }[]>(
      OtpCode.findAll({ raw: true }),
    );

    expect(result).toEqual({
      channel: 'sms',
      targetMasked: maskOtpTarget('sms', '0909999888'),
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
    });
    expect(mocks.sendOtpSms).toHaveBeenCalledTimes(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId, purpose: 'change_phone', channel: 'sms' });
  });

  it('sends an email code for a new address', async () => {
    const userId = await createUserRow();

    const result = await requestContactChangeOtp(userId, {
      channel: 'email',
      target: 'brand-new@example.com',
      currentPassword: PASSWORD,
    });

    expect(result.channel).toBe('email');
    expect(mocks.sendOtpEmail).toHaveBeenCalledTimes(1);
    expect(await OtpCode.count({ where: { purpose: 'change_email', userId } })).toBe(1);
  });

  it('requires the current password', async () => {
    const userId = await createUserRow();

    await expect(
      requestContactChangeOtp(userId, {
        channel: 'sms',
        target: '0909999888',
        currentPassword: 'wrong',
      }),
    ).rejects.toMatchObject({ code: 'PASSWORD_INCORRECT' });

    expect(mocks.sendOtpSms).not.toHaveBeenCalled();
    expect(await OtpCode.count()).toBe(0);
  });

  it('rejects the current target', async () => {
    const userId = await createUserRow({ phone: '0901111222' });

    await expect(
      requestContactChangeOtp(userId, {
        channel: 'sms',
        target: '0901111222',
        currentPassword: PASSWORD,
      }),
    ).rejects.toMatchObject({ code: 'CONTACT_UNCHANGED' });
  });

  it('rejects a target owned by another account', async () => {
    await createUserRow({ phone: '0901111222' });
    const userId = await createUserRow({ phone: '0933333444' });

    await expect(
      requestContactChangeOtp(userId, {
        channel: 'sms',
        target: '0901111222',
        currentPassword: PASSWORD,
      }),
    ).rejects.toMatchObject({ code: 'PHONE_ALREADY_REGISTERED' });
  });

  it('rejects locked accounts', async () => {
    const userId = await createUserRow({ status: 'locked' });

    await expect(
      requestContactChangeOtp(userId, {
        channel: 'sms',
        target: '0909999888',
        currentPassword: PASSWORD,
      }),
    ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_ACTIVE' });
  });
});

describe('confirmContactChange', () => {
  it('changes the phone, marks it verified and audits masked values', async () => {
    const userId = await createUserRow({ phone: '0901111222' });
    const otpId = await createOtp({
      userId,
      target: '0909999888',
      channel: 'sms',
      purpose: 'change_phone',
    });

    const result = await confirmContactChange(
      userId,
      { channel: 'sms', target: '0909999888', otpCode: '123456' },
      context,
    );

    const user = await findUser(userId);
    const otp = await raw<{ consumedAt: Date | null } | null>(
      OtpCode.findByPk(otpId, { raw: true }),
    );
    const logs = await sequelize.query<{ oldData: unknown; newData: unknown }>(
      "SELECT oldData, newData FROM activity_logs WHERE actionType = 'contact_changed'",
      { type: QueryTypes.SELECT },
    );

    expect(result.user.phone).toBe('0909999888');
    expect(user?.phone).toBe('0909999888');
    expect(user?.phoneVerifiedAt).toBeInstanceOf(Date);
    expect(otp?.consumedAt).toBeInstanceOf(Date);
    expect(logs).toHaveLength(1);
    expect(JSON.stringify(logs[0]?.oldData)).toContain(maskOtpTarget('sms', '0901111222'));
    expect(JSON.stringify(logs[0]?.newData)).toContain(maskOtpTarget('sms', '0909999888'));
    expect(JSON.stringify(logs[0])).not.toContain('0909999888"');
  });

  it('changes the email and marks it verified', async () => {
    const userId = await createUserRow({
      phone: '0901111222',
      email: 'old@example.com',
      emailVerified: false,
    });
    await createOtp({
      userId,
      target: 'new@example.com',
      channel: 'email',
      purpose: 'change_email',
    });

    const result = await confirmContactChange(
      userId,
      { channel: 'email', target: 'new@example.com', otpCode: '123456' },
      context,
    );
    const user = await findUser(userId);

    expect(result.user.email).toBe('new@example.com');
    expect(user?.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('rejects a wrong code, persists the attempt and keeps the contact', async () => {
    const userId = await createUserRow({ phone: '0901111222' });
    const otpId = await createOtp({
      userId,
      target: '0909999888',
      channel: 'sms',
      purpose: 'change_phone',
    });

    await expect(
      confirmContactChange(
        userId,
        { channel: 'sms', target: '0909999888', otpCode: '000000' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OTP_INVALID' });

    const otp = await raw<{ attempts: number } | null>(
      OtpCode.findByPk(otpId, { raw: true }),
    );
    expect(otp?.attempts).toBe(1);
    expect((await findUser(userId))?.phone).toBe('0901111222');
  });

  it('reports too many attempts on the last wrong code', async () => {
    const userId = await createUserRow();
    await createOtp({
      userId,
      target: '0909999888',
      channel: 'sms',
      purpose: 'change_phone',
      attempts: env.auth.otp.maxAttempts - 1,
    });

    await expect(
      confirmContactChange(
        userId,
        { channel: 'sms', target: '0909999888', otpCode: '000000' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OTP_TOO_MANY_ATTEMPTS' });
  });

  it('rejects missing, expired, consumed and foreign OTPs', async () => {
    const userId = await createUserRow();
    const other = await createUserRow({ phone: '0955555666' });
    const expiredId = await createOtp({
      userId,
      target: '0909999888',
      channel: 'sms',
      purpose: 'change_phone',
      expiresAt: new Date(Date.now() - 1_000),
    });

    await expect(
      confirmContactChange(
        userId,
        { channel: 'sms', target: '0909999888', otpCode: '123456' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OTP_EXPIRED' });

    await updateRow(sequelize, 'otp_codes', expiredId, { consumedAt: new Date() });

    await expect(
      confirmContactChange(
        userId,
        { channel: 'sms', target: '0909999888', otpCode: '123456' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OTP_INVALID' });

    await createOtp({
      userId: other,
      target: '0933333444',
      channel: 'sms',
      purpose: 'change_phone',
    });

    await expect(
      confirmContactChange(
        userId,
        { channel: 'sms', target: '0933333444', otpCode: '123456' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OTP_INVALID' });
  });

  it('reports a conflict when the target was taken after the OTP was issued', async () => {
    const userId = await createUserRow();
    await createUserRow({ phone: '0909999888' });
    await createOtp({
      userId,
      target: '0909999888',
      channel: 'sms',
      purpose: 'change_phone',
    });

    await expect(
      confirmContactChange(
        userId,
        { channel: 'sms', target: '0909999888', otpCode: '123456' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'PHONE_ALREADY_REGISTERED' });
  });

  it('rejects when the contact is already the target', async () => {
    const userId = await createUserRow({ phone: '0901111222' });
    await createOtp({
      userId,
      target: '0909999888',
      channel: 'sms',
      purpose: 'change_phone',
    });
    await updateRow(sequelize, 'users', userId, { phone: '0909999888' });

    await expect(
      confirmContactChange(
        userId,
        { channel: 'sms', target: '0909999888', otpCode: '123456' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'CONTACT_UNCHANGED' });
  });

  it('rejects locked accounts', async () => {
    const userId = await createUserRow({ status: 'locked' });
    await createOtp({
      userId,
      target: '0909999888',
      channel: 'sms',
      purpose: 'change_phone',
    });

    await expect(
      confirmContactChange(
        userId,
        { channel: 'sms', target: '0909999888', otpCode: '123456' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_ACTIVE' });
  });
});
