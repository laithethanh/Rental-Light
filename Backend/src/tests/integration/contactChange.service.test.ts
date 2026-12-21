import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../../config/env';
import { sequelize } from '../../config/database';
import {
  Notification,
  User,
  type NotificationAttributes,
  type UserAttributes,
} from '../../models';
import {
  confirmContactChange,
  requestContactChangeOtp,
} from '../../services/contactChange.service';
import {
  confirmContactVerification,
  requestContactVerifyOtp,
} from '../../services/contactVerification.service';
import { CONTACT_VERIFICATION_RELATED_TYPE } from '../../services/notification.service';
import { hashPassword } from '../../services/password.service';
import { maskOtpTarget } from '../../utils/otp';
import { resetDatabase } from '../helpers/database';
import { insertRow, nextSequence, updateRow } from '../helpers/factories';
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
  purpose: 'change_phone' | 'change_email' | 'verify_phone' | 'verify_email';
  code?: string;
  attempts?: number;
  expiresAt?: Date;
}) => createTestOtp(input);

const createUserRow = async (overrides: {
  phone?: string;
  email?: string | null;
  status?: 'active' | 'locked';
  phoneVerified?: boolean;
  emailVerified?: boolean;
} = {}): Promise<number> =>
  insertRow(sequelize, 'users', {
    fullName: 'Contact Tester',
    phone: overrides.phone ?? `090${String(nextSequence()).padStart(8, '0').slice(-8)}`,
    email: overrides.email === undefined ? `contact${nextSequence()}@example.com` : overrides.email,
    password: passwordHash,
    status: overrides.status ?? 'active',
    phoneVerifiedAt: overrides.phoneVerified === false ? null : new Date(),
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

    const challenge = await getTestOtp({
      userId,
      target: '0909999888',
      channel: 'sms',
      purpose: 'change_phone',
    });

    expect(result).toEqual({
      channel: 'sms',
      targetMasked: maskOtpTarget('sms', '0909999888'),
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
      devCode: String(mocks.sendOtpSms.mock.calls[0]?.[1]),
    });
    expect(mocks.sendOtpSms).toHaveBeenCalledTimes(1);
    expect(challenge).toMatchObject({ userId, purpose: 'change_phone', channel: 'sms' });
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
    expect(await getTestOtp({
      userId,
      target: 'brand-new@example.com',
      channel: 'email',
      purpose: 'change_email',
    })).toMatchObject({ userId });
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
    expect(await getTestOtp({
      userId,
      target: '0909999888',
      channel: 'sms',
      purpose: 'change_phone',
    })).toBeNull();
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

  it('blocks changing a contact that has not been verified yet', async () => {
    const userId = await createUserRow({
      phone: '0901111222',
      email: 'unverified@example.com',
      emailVerified: false,
    });

    await expect(
      requestContactChangeOtp(userId, {
        channel: 'email',
        target: 'new@example.com',
        currentPassword: PASSWORD,
      }),
    ).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });

    expect(mocks.sendOtpEmail).not.toHaveBeenCalled();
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
    await createOtp({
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
    const otp = await getTestOtp({
      userId,
      target: '0909999888',
      channel: 'sms',
      purpose: 'change_phone',
    });
    const logs = await sequelize.query<{ oldData: unknown; newData: unknown }>(
      "SELECT oldData, newData FROM activity_logs WHERE actionType = 'contact_changed'",
      { type: QueryTypes.SELECT },
    );

    expect(result.user.phone).toBe('0909999888');
    expect(user?.phone).toBe('0909999888');
    expect(user?.phoneVerifiedAt).toBeInstanceOf(Date);
    expect(otp).toBeNull();
    expect(logs).toHaveLength(1);
    expect(JSON.stringify(logs[0]?.oldData)).toContain(maskOtpTarget('sms', '0901111222'));
    expect(JSON.stringify(logs[0]?.newData)).toContain(maskOtpTarget('sms', '0909999888'));
    expect(JSON.stringify(logs[0])).not.toContain('0909999888"');
  });

  it('changes the email and marks it verified', async () => {
    const userId = await createUserRow({
      phone: '0901111222',
      email: 'old@example.com',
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
    await createOtp({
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

    const otp = await getTestOtp({
      userId,
      target: '0909999888',
      channel: 'sms',
      purpose: 'change_phone',
    });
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
    const expired = await createOtp({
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

    await removeTestOtp(expired);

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

describe('contact verification', () => {
  it('sends an OTP to the current email and marks it verified', async () => {
    const userId = await createUserRow({
      email: 'verify-me@example.com',
      emailVerified: false,
    });
    const notification = await raw<{ id: number }>(
      Notification.create({
        userId,
        title: 'Xác minh thông tin liên hệ',
        message: null,
        type: 'system',
        relatedType: CONTACT_VERIFICATION_RELATED_TYPE,
        relatedId: userId,
        channels: ['in_app'],
        isRead: false,
        readAt: null,
      }),
    );

    const request = await requestContactVerifyOtp(userId, { channel: 'email' });

    expect(request).toEqual({
      channel: 'email',
      targetMasked: maskOtpTarget('email', 'verify-me@example.com'),
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
    });
    expect(mocks.sendOtpEmail).toHaveBeenCalledTimes(1);
    expect(
      await getTestOtp({
        userId,
        target: 'verify-me@example.com',
        channel: 'email',
        purpose: 'verify_email',
      }),
    ).toMatchObject({ userId, purpose: 'verify_email' });

    const code = mocks.sendOtpEmail.mock.calls[0]?.[1] as string;

    const result = await confirmContactVerification(
      userId,
      { channel: 'email', otpCode: code },
      context,
    );
    const user = await findUser(userId);
    const logs = await sequelize.query<{ newData: unknown }>(
      "SELECT newData FROM activity_logs WHERE actionType = 'contact_verified'",
      { type: QueryTypes.SELECT },
    );

    const updatedNotification = await raw<NotificationAttributes | null>(
      Notification.findByPk(notification.id, { raw: true }),
    );

    expect(result.user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(user?.emailVerifiedAt).toBeInstanceOf(Date);
    expect(logs).toHaveLength(1);
    expect(JSON.stringify(logs[0]?.newData)).toContain(
      maskOtpTarget('email', 'verify-me@example.com'),
    );
    expect(JSON.stringify(logs[0]?.newData)).not.toContain('verify-me@example.com"');
    expect(updatedNotification?.isRead).toBeTruthy();
    expect(updatedNotification?.readAt).toBeInstanceOf(Date);
  });

  it('sends an OTP to the current phone and marks it verified', async () => {
    const userId = await createUserRow({
      phone: '0901111222',
      phoneVerified: false,
    });

    await requestContactVerifyOtp(userId, { channel: 'sms' });

    expect(mocks.sendOtpSms).toHaveBeenCalledTimes(1);
    expect(
      await getTestOtp({
        userId,
        target: '0901111222',
        channel: 'sms',
        purpose: 'verify_phone',
      }),
    ).toMatchObject({ userId, purpose: 'verify_phone' });

    const code = mocks.sendOtpSms.mock.calls[0]?.[1] as string;

    await confirmContactVerification(
      userId,
      { channel: 'sms', otpCode: code },
      context,
    );

    expect((await findUser(userId))?.phoneVerifiedAt).toBeInstanceOf(Date);
  });

  it('rejects already verified contacts and missing email', async () => {
    const verified = await createUserRow();
    const noEmail = await createUserRow({ email: null });

    await expect(
      requestContactVerifyOtp(verified, { channel: 'email' }),
    ).rejects.toMatchObject({ code: 'EMAIL_ALREADY_VERIFIED' });

    await expect(
      requestContactVerifyOtp(noEmail, { channel: 'email' }),
    ).rejects.toMatchObject({ code: 'EMAIL_NOT_SET' });
  });

  it('rejects a wrong verification code', async () => {
    const userId = await createUserRow({ emailVerified: false });
    await requestContactVerifyOtp(userId, { channel: 'email' });

    const code = mocks.sendOtpEmail.mock.calls[0]?.[1] as string;
    const wrongCode = code === '000000' ? '111111' : '000000';

    await expect(
      confirmContactVerification(
        userId,
        { channel: 'email', otpCode: wrongCode },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OTP_INVALID' });

    expect((await findUser(userId))?.emailVerifiedAt).toBeNull();
  });

  it('lets the user correct a mistyped email and verify the corrected value', async () => {
    const userId = await createUserRow({
      email: 'typo@example.com',
      emailVerified: false,
    });

    const request = await requestContactVerifyOtp(userId, {
      channel: 'email',
      target: 'corrected@example.com',
      currentPassword: PASSWORD,
    });

    expect(request.targetMasked).toBe(maskOtpTarget('email', 'corrected@example.com'));
    expect(mocks.sendOtpEmail).toHaveBeenCalledTimes(1);
    expect(
      await getTestOtp({
        userId,
        target: 'corrected@example.com',
        channel: 'email',
        purpose: 'verify_email',
      }),
    ).toMatchObject({ userId, purpose: 'verify_email' });
    expect((await findUser(userId))?.email).toBe('typo@example.com');

    const code = mocks.sendOtpEmail.mock.calls[0]?.[1] as string;

    const result = await confirmContactVerification(
      userId,
      { channel: 'email', target: 'corrected@example.com', otpCode: code },
      context,
    );

    const user = await findUser(userId);
    const logs = await sequelize.query<{ oldData: unknown; newData: unknown }>(
      "SELECT oldData, newData FROM activity_logs WHERE actionType = 'contact_verified'",
      { type: QueryTypes.SELECT },
    );

    expect(result.user.email).toBe('corrected@example.com');
    expect(user?.email).toBe('corrected@example.com');
    expect(user?.emailVerifiedAt).toBeInstanceOf(Date);
    expect(logs).toHaveLength(1);
    expect(JSON.stringify(logs[0]?.oldData)).toContain(
      maskOtpTarget('email', 'typo@example.com'),
    );
    expect(JSON.stringify(logs[0]?.newData)).toContain(
      maskOtpTarget('email', 'corrected@example.com'),
    );
    expect(JSON.stringify(logs[0]?.newData)).not.toContain('corrected@example.com"');
  });

  it('requires the current password when correcting the contact', async () => {
    const userId = await createUserRow({ emailVerified: false });

    await expect(
      requestContactVerifyOtp(userId, {
        channel: 'email',
        target: 'corrected@example.com',
      }),
    ).rejects.toMatchObject({ code: 'PASSWORD_REQUIRED' });

    expect(mocks.sendOtpEmail).not.toHaveBeenCalled();
  });

  it('rejects correcting with a wrong password', async () => {
    const userId = await createUserRow({ emailVerified: false });

    await expect(
      requestContactVerifyOtp(userId, {
        channel: 'email',
        target: 'corrected@example.com',
        currentPassword: 'wrong-password',
      }),
    ).rejects.toMatchObject({ code: 'PASSWORD_INCORRECT' });

    expect(mocks.sendOtpEmail).not.toHaveBeenCalled();
  });

  it('rejects a corrected target owned by another account', async () => {
    await createUserRow({ email: 'taken@example.com' });
    const userId = await createUserRow({ emailVerified: false });

    await expect(
      requestContactVerifyOtp(userId, {
        channel: 'email',
        target: 'taken@example.com',
        currentPassword: PASSWORD,
      }),
    ).rejects.toMatchObject({ code: 'EMAIL_ALREADY_REGISTERED' });

    expect(mocks.sendOtpEmail).not.toHaveBeenCalled();
  });

  it('rejects correcting to a target taken after the OTP was issued', async () => {
    const userId = await createUserRow({ emailVerified: false });
    await requestContactVerifyOtp(userId, {
      channel: 'email',
      target: 'corrected@example.com',
      currentPassword: PASSWORD,
    });

    const code = mocks.sendOtpEmail.mock.calls[0]?.[1] as string;
    await createUserRow({ email: 'corrected@example.com' });

    await expect(
      confirmContactVerification(
        userId,
        { channel: 'email', target: 'corrected@example.com', otpCode: code },
        context,
      ),
    ).rejects.toMatchObject({ code: 'EMAIL_ALREADY_REGISTERED' });

    expect((await findUser(userId))?.email).not.toBe('corrected@example.com');
  });
});
