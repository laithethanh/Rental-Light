import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../../config/env';
import { sequelize } from '../../config/database';
import { OtpCode, type OtpCodeAttributes } from '../../models';
import {
  OTP_PURPOSE_CHANGE_EMAIL,
  OTP_PURPOSE_REGISTER,
  OTP_PURPOSE_RESET_PASSWORD,
  assertOtpUsable,
  contactChangePurposeFor,
  findLatestOtp,
  incrementFailedOtpAttempt,
  isOtpCodeValid,
  sendContactChangeOtp,
  sendOtp,
  sendRegistrationOtp,
} from '../../services/otp.service';
import { hashOtpCode, maskOtpTarget } from '../../utils/otp';
import { resetDatabase } from '../helpers/database';
import { createUser, insertRow, updateRow } from '../helpers/factories';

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

type OtpRow = OtpCodeAttributes;
type OtpInstance = Parameters<typeof assertOtpUsable>[0];

const raw = <T>(query: Promise<unknown>): Promise<T> => query as unknown as Promise<T>;

const otpRows = (): Promise<OtpRow[]> =>
  raw<OtpRow[]>(OtpCode.findAll({ order: [['id', 'ASC']], raw: true }));

const loadOtp = async (id: number): Promise<OtpInstance> =>
  raw<OtpInstance>(OtpCode.findByPk(id));

const latestCreatedAt = (): Date => new Date(Date.now() - 120_000);

const createOtp = async (
  overrides: Partial<OtpRow> & { target: string; channel: 'sms' | 'email' },
): Promise<number> => {
  const createdAt = overrides.createdAt ?? new Date();

  return insertRow(sequelize, 'otp_codes', {
    userId: overrides.userId ?? null,
    target: overrides.target,
    channel: overrides.channel,
    purpose: overrides.purpose ?? OTP_PURPOSE_REGISTER,
    codeHash: overrides.codeHash ?? hashOtpCode('123456', env.auth.otp.hashPepper),
    attempts: overrides.attempts ?? 0,
    expiresAt: overrides.expiresAt ?? new Date(Date.now() + env.auth.otp.ttlSeconds * 1000),
    consumedAt: overrides.consumedAt ?? null,
    createdAt,
  });
};

const errorCodeOf = (run: () => void): string | undefined => {
  try {
    run();
  } catch (error) {
    return (error as { code?: string }).code;
  }

  return undefined;
};

const codeFromLastSmsSend = (): string => {
  const call = mocks.sendOtpSms.mock.calls.at(-1);
  return String(call?.[1]);
};

const codeFromLastEmailSend = (): string => {
  const call = mocks.sendOtpEmail.mock.calls.at(-1);
  return String(call?.[1]);
};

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

describe('sendOtp', () => {
  it('stores a hashed code and delivers the plaintext one via SMS', async () => {
    const result = await sendOtp({
      purpose: OTP_PURPOSE_REGISTER,
      channel: 'sms',
      target: '0901234567',
      userId: null,
    });

    const rows = await otpRows();
    const sentCode = codeFromLastSmsSend();

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      purpose: OTP_PURPOSE_REGISTER,
      channel: 'sms',
      target: '0901234567',
      userId: null,
      attempts: 0,
      consumedAt: null,
    });
    expect(rows[0]?.codeHash).not.toBe(sentCode);
    expect(rows[0]?.codeHash).toBe(hashOtpCode(sentCode, env.auth.otp.hashPepper));
    expect(result).toEqual({
      channel: 'sms',
      targetMasked: maskOtpTarget('sms', '0901234567'),
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
    });
    expect(mocks.sendOtpSms).toHaveBeenCalledWith(
      '0901234567',
      sentCode,
      env.auth.otp.ttlSeconds,
    );
  });

  it('delivers via email when requested', async () => {
    await sendOtp({
      purpose: OTP_PURPOSE_RESET_PASSWORD,
      channel: 'email',
      target: 'user@example.com',
      userId: null,
    });

    expect(mocks.sendOtpEmail).toHaveBeenCalledWith(
      'user@example.com',
      codeFromLastEmailSend(),
      env.auth.otp.ttlSeconds,
    );
    expect(mocks.sendOtpSms).not.toHaveBeenCalled();
  });

  it('enforces the resend cooldown per owner', async () => {
    await createOtp({
      target: '0901234567',
      channel: 'sms',
      createdAt: new Date(Date.now() - 5_000),
    });

    await expect(
      sendOtp({
        purpose: OTP_PURPOSE_REGISTER,
        channel: 'sms',
        target: '0901234567',
        userId: null,
      }),
    ).rejects.toMatchObject({
      code: 'OTP_RESEND_TOO_SOON',
      retryAfterSeconds: expect.any(Number),
    });

    expect(mocks.sendOtpSms).not.toHaveBeenCalled();
  });

  it('does not let another owner block the cooldown', async () => {
    const user = await createUser(sequelize);

    await createOtp({
      target: '0901234567',
      channel: 'sms',
      userId: null,
      createdAt: new Date(Date.now() - 5_000),
    });

    await expect(
      sendOtp({
        purpose: OTP_PURPOSE_REGISTER,
        channel: 'sms',
        target: '0901234567',
        userId: user,
      }),
    ).resolves.toMatchObject({ channel: 'sms' });

    expect(await OtpCode.count()).toBe(2);
  });

  it('consumes previous open codes of the same owner, target and purpose', async () => {
    const user = await createUser(sequelize);
    const previous = await createOtp({
      target: 'user@example.com',
      channel: 'email',
      purpose: OTP_PURPOSE_RESET_PASSWORD,
      userId: user,
      createdAt: latestCreatedAt(),
    });
    const foreign = await createOtp({
      target: 'user@example.com',
      channel: 'email',
      purpose: OTP_PURPOSE_RESET_PASSWORD,
      userId: null,
      createdAt: latestCreatedAt(),
    });

    await sendOtp({
      purpose: OTP_PURPOSE_RESET_PASSWORD,
      channel: 'email',
      target: 'user@example.com',
      userId: user,
    });

    const rows = await otpRows();
    expect(rows.find((row) => row.id === previous)?.consumedAt).toBeInstanceOf(Date);
    expect(rows.find((row) => row.id === foreign)?.consumedAt).toBeNull();
    expect(rows.filter((row) => row.consumedAt === null)).toHaveLength(2);
  });

  it('rejects when the daily send limit for the target is reached', async () => {
    const count = env.auth.otp.maxSendsPerTargetPerDay;

    for (let index = 0; index < count; index += 1) {
      await createOtp({
        target: '0901234567',
        channel: 'sms',
        purpose: OTP_PURPOSE_REGISTER,
        createdAt: new Date(Date.now() - (count - index) * 60_000),
      });
    }

    await expect(
      sendOtp({
        purpose: OTP_PURPOSE_REGISTER,
        channel: 'sms',
        target: '0901234567',
        userId: null,
      }),
    ).rejects.toMatchObject({
      code: 'OTP_SEND_LIMIT_EXCEEDED',
      retryAfterSeconds: expect.any(Number),
    });

    expect(mocks.sendOtpSms).not.toHaveBeenCalled();
  });

  it('consumes the code without logging sensitive provider details when delivery fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.sendOtpSms.mockRejectedValueOnce(
      new Error('gateway down', { cause: 'otp 654321 access-token-value' }),
    );

    await expect(
      sendOtp({
        purpose: OTP_PURPOSE_REGISTER,
        channel: 'sms',
        target: '0901234567',
        userId: null,
      }),
    ).rejects.toMatchObject({ code: 'OTP_DELIVERY_FAILED' });

    const rows = await otpRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.consumedAt).toBeInstanceOf(Date);

    const logged = errorSpy.mock.calls.flat().join(' ');
    expect(logged).not.toContain('654321');
    expect(logged).not.toContain('access-token-value');
    errorSpy.mockRestore();
  });
});

describe('sendRegistrationOtp', () => {
  it('rejects an already registered phone', async () => {
    await createUser(sequelize, { phone: '0901234567' });

    await expect(
      sendRegistrationOtp({ channel: 'sms', target: '0901234567' }),
    ).rejects.toMatchObject({ code: 'PHONE_ALREADY_REGISTERED' });

    expect(await OtpCode.count()).toBe(0);
  });

  it('rejects an already registered email', async () => {
    await createUser(sequelize, { email: 'taken@example.com' });

    await expect(
      sendRegistrationOtp({ channel: 'email', target: 'taken@example.com' }),
    ).rejects.toMatchObject({ code: 'EMAIL_ALREADY_REGISTERED' });
  });
});

describe('sendContactChangeOtp', () => {
  it('allows the owner to request a code for their current target', async () => {
    const user = await createUser(sequelize, { phone: '0901234567' });

    await expect(
      sendContactChangeOtp({ channel: 'sms', target: '0901234567', userId: user }),
    ).resolves.toMatchObject({ channel: 'sms' });

    expect(await OtpCode.count()).toBe(1);
    expect(contactChangePurposeFor('sms')).toBe('change_phone');
    expect(contactChangePurposeFor('email')).toBe(OTP_PURPOSE_CHANGE_EMAIL);
  });

  it('rejects a target owned by another account', async () => {
    await createUser(sequelize, { phone: '0909999999' });
    const user = await createUser(sequelize);

    await expect(
      sendContactChangeOtp({ channel: 'sms', target: '0909999999', userId: user }),
    ).rejects.toMatchObject({ code: 'PHONE_ALREADY_REGISTERED' });
  });
});

describe('findLatestOtp', () => {
  it('scopes by owner, purpose and channel and returns the newest row', async () => {
    const user = await createUser(sequelize);
    const target = 'user@example.com';

    const older = await createOtp({
      target,
      channel: 'email',
      purpose: OTP_PURPOSE_RESET_PASSWORD,
      userId: user,
      createdAt: new Date(Date.now() - 120_000),
    });
    const newest = await createOtp({
      target,
      channel: 'email',
      purpose: OTP_PURPOSE_RESET_PASSWORD,
      userId: user,
      createdAt: new Date(Date.now() - 60_000),
    });
    await createOtp({
      target,
      channel: 'email',
      purpose: OTP_PURPOSE_RESET_PASSWORD,
      userId: null,
      createdAt: latestCreatedAt(),
    });
    await createOtp({
      target,
      channel: 'email',
      purpose: OTP_PURPOSE_CHANGE_EMAIL,
      userId: user,
      createdAt: latestCreatedAt(),
    });

    const found = await findLatestOtp({
      userId: user,
      target,
      channel: 'email',
      purpose: OTP_PURPOSE_RESET_PASSWORD,
    });

    expect(found?.id).toBe(newest);
    expect(found?.id).not.toBe(older);
  });
});

describe('OTP validation helpers', () => {
  it('rejects consumed, expired and exhausted codes', async () => {
    const valid = await loadOtp(await createOtp({ target: '0901234567', channel: 'sms' }));
    const consumed = await loadOtp(
      await createOtp({ target: '0901234567', channel: 'sms', consumedAt: new Date() }),
    );
    const expired = await loadOtp(
      await createOtp({
        target: '0901234567',
        channel: 'sms',
        expiresAt: new Date(Date.now() - 1_000),
      }),
    );
    const exhausted = await loadOtp(
      await createOtp({
        target: '0901234567',
        channel: 'sms',
        attempts: env.auth.otp.maxAttempts,
      }),
    );

    expect(errorCodeOf(() => assertOtpUsable(valid))).toBeUndefined();
    expect(errorCodeOf(() => assertOtpUsable(consumed))).toBe('OTP_INVALID');
    expect(errorCodeOf(() => assertOtpUsable(expired))).toBe('OTP_EXPIRED');
    expect(errorCodeOf(() => assertOtpUsable(exhausted))).toBe('OTP_TOO_MANY_ATTEMPTS');
  });

  it('increments failed attempts and verifies the hashed code', async () => {
    const code = '654321';
    const id = await createOtp({ target: '0901234567', channel: 'sms' });
    const otp = await loadOtp(id);
    const hashed = hashOtpCode(code, env.auth.otp.hashPepper);

    await updateRow(sequelize, 'otp_codes', id, { codeHash: hashed });
    const updated = await loadOtp(id);

    expect(isOtpCodeValid(code, updated)).toBe(true);
    expect(isOtpCodeValid('000000', updated)).toBe(false);

    const transaction = await sequelize.transaction();
    const attempts = await incrementFailedOtpAttempt(updated, transaction);
    await transaction.commit();

    expect(attempts).toBe(1);
    const stored = await loadOtp(id);
    expect(stored.attempts).toBe(1);
    expect(otp.attempts).toBe(0);
  });
});
