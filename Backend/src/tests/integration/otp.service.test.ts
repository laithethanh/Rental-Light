import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../../config/env';
import { sequelize } from '../../config/database';
import { redis } from '../../config/redis';
import {
  OTP_PURPOSE_CHANGE_EMAIL,
  OTP_PURPOSE_REGISTER,
  OTP_PURPOSE_RESET_PASSWORD,
  assertOtpUsable,
  contactChangePurposeFor,
  consumeOtpAfterCommit,
  findLatestOtp,
  incrementFailedOtpAttempt,
  isOtpCodeValid,
  sendContactChangeOtp,
  sendOtp,
  sendRegistrationOtp,
  reserveValidOtp,
  shouldExposeDevOtpCode,
} from '../../services/otp.service';
import type { OtpChallenge } from '../../services/otp.store';
import { hashOtpCode, maskOtpTarget } from '../../utils/otp';
import { resetDatabase } from '../helpers/database';
import { createUser } from '../helpers/factories';
import { createTestOtp, getTestOtp } from '../helpers/otp';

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

const errorCodeOf = (run: () => void): string | undefined => {
  try {
    run();
  } catch (error) {
    return (error as { code?: string }).code;
  }

  return undefined;
};

const codeFromLastSmsSend = (): string => String(mocks.sendOtpSms.mock.calls.at(-1)?.[1]);
const codeFromLastEmailSend = (): string => String(mocks.sendOtpEmail.mock.calls.at(-1)?.[1]);

beforeEach(async () => {
  await resetDatabase(sequelize);
  mocks.sendOtpSms.mockReset().mockResolvedValue(undefined);
  mocks.sendOtpEmail.mockReset().mockResolvedValue(undefined);
});

afterAll(async () => {
  await sequelize.close();
});

describe('sendOtp', () => {
  it('stores a hashed code in Redis and delivers the plaintext one via SMS', async () => {
    const result = await sendOtp({
      purpose: OTP_PURPOSE_REGISTER,
      channel: 'sms',
      target: '0901234567',
      userId: null,
    });
    const sentCode = codeFromLastSmsSend();
    const challenge = await getTestOtp({
      userId: null,
      target: '0901234567',
      channel: 'sms',
      purpose: OTP_PURPOSE_REGISTER,
    });

    expect(challenge).toMatchObject({
      purpose: OTP_PURPOSE_REGISTER,
      channel: 'sms',
      target: '0901234567',
      userId: null,
      attempts: 0,
      consumedAt: null,
    });
    expect(challenge?.codeHash).not.toBe(sentCode);
    expect(challenge?.codeHash).toBe(hashOtpCode(sentCode, env.auth.otp.hashPepper));
    expect(result).toEqual({
      channel: 'sms',
      targetMasked: maskOtpTarget('sms', '0901234567'),
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
      devCode: sentCode,
    });
    expect(mocks.sendOtpSms).toHaveBeenCalledWith(
      '0901234567',
      sentCode,
      env.auth.otp.ttlSeconds,
      OTP_PURPOSE_REGISTER,
    );
  });

  it('delivers via email when requested', async () => {
    const result = await sendOtp({
      purpose: OTP_PURPOSE_RESET_PASSWORD,
      channel: 'email',
      target: 'user@example.com',
      userId: null,
    });

    expect(result).toEqual({
      channel: 'email',
      targetMasked: maskOtpTarget('email', 'user@example.com'),
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
    });
    expect(mocks.sendOtpEmail).toHaveBeenCalledWith(
      'user@example.com',
      codeFromLastEmailSend(),
      env.auth.otp.ttlSeconds,
      OTP_PURPOSE_RESET_PASSWORD,
    );
    expect(mocks.sendOtpSms).not.toHaveBeenCalled();
  });

  it('exposes devCode only for SMS sent through the console provider outside production', () => {
    expect(shouldExposeDevOtpCode('sms')).toBe(true);
    expect(shouldExposeDevOtpCode('email')).toBe(false);

    const mutableEnv = env as unknown as {
      isProduction: boolean;
      sms: { provider: 'console' | 'speedsms' };
    };
    const originalProvider = mutableEnv.sms.provider;
    const originalIsProduction = mutableEnv.isProduction;

    try {
      mutableEnv.sms.provider = 'speedsms';
      expect(shouldExposeDevOtpCode('sms')).toBe(false);

      mutableEnv.sms.provider = originalProvider;
      mutableEnv.isProduction = true;
      expect(shouldExposeDevOtpCode('sms')).toBe(false);
    } finally {
      mutableEnv.sms.provider = originalProvider;
      mutableEnv.isProduction = originalIsProduction;
    }
  });

  it('enforces the resend cooldown for the same owner and challenge scope', async () => {
    await createTestOtp({
      target: '0901234567',
      channel: 'sms',
      purpose: OTP_PURPOSE_REGISTER,
      userId: null,
      createdAt: new Date(Date.now() - 5_000),
      preserveAdmissionState: true,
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
    await createTestOtp({
      target: '0901234567',
      channel: 'sms',
      purpose: OTP_PURPOSE_REGISTER,
      userId: null,
      preserveAdmissionState: true,
    });

    await expect(
      sendOtp({
        purpose: OTP_PURPOSE_REGISTER,
        channel: 'sms',
        target: '0901234567',
        userId: user,
      }),
    ).resolves.toMatchObject({ channel: 'sms' });

    expect(await getTestOtp({
      userId: user,
      target: '0901234567',
      channel: 'sms',
      purpose: OTP_PURPOSE_REGISTER,
    })).toMatchObject({ userId: user });
  });

  it('tracks the daily send limit by target and purpose across owners', async () => {
    const count = env.auth.otp.maxSendsPerTargetPerDay;

    for (let index = 0; index < count; index += 1) {
      await createTestOtp({
        target: '0901234567',
        channel: 'sms',
        purpose: OTP_PURPOSE_REGISTER,
        userId: 50_000 + index,
        preserveAdmissionState: true,
      });
    }

    await expect(
      sendOtp({
        purpose: OTP_PURPOSE_REGISTER,
        channel: 'sms',
        target: '0901234567',
        userId: 60_000,
      }),
    ).rejects.toMatchObject({
      code: 'OTP_SEND_LIMIT_EXCEEDED',
      retryAfterSeconds: expect.any(Number),
    });

    expect(mocks.sendOtpSms).not.toHaveBeenCalled();
  });

  it('removes the Redis challenge and does not log provider details when delivery fails', async () => {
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

    expect(await getTestOtp({
      userId: null,
      target: '0901234567',
      channel: 'sms',
      purpose: OTP_PURPOSE_REGISTER,
    })).toBeNull();

    const logged = errorSpy.mock.calls.flat().join(' ');
    expect(logged).not.toContain('654321');
    expect(logged).not.toContain('access-token-value');
    errorSpy.mockRestore();
  });

  it('does not charge the daily quota or cooldown when delivery fails', async () => {
    const count = env.auth.otp.maxSendsPerTargetPerDay;

    for (let index = 0; index < count - 1; index += 1) {
      await createTestOtp({
        target: '0901234567',
        channel: 'sms',
        purpose: OTP_PURPOSE_REGISTER,
        userId: 50_000 + index,
        preserveAdmissionState: true,
      });
    }

    mocks.sendOtpSms.mockRejectedValueOnce(new Error('gateway down'));

    await expect(
      sendOtp({
        purpose: OTP_PURPOSE_REGISTER,
        channel: 'sms',
        target: '0901234567',
        userId: 60_000,
      }),
    ).rejects.toMatchObject({ code: 'OTP_DELIVERY_FAILED' });

    // The failed send must free its cooldown and daily slot so an immediate retry
    // succeeds instead of hitting OTP_RESEND_TOO_SOON / OTP_SEND_LIMIT_EXCEEDED.
    mocks.sendOtpSms.mockResolvedValueOnce(undefined);

    await expect(
      sendOtp({
        purpose: OTP_PURPOSE_REGISTER,
        channel: 'sms',
        target: '0901234567',
        userId: 60_000,
      }),
    ).resolves.toMatchObject({ channel: 'sms' });
  });
});

describe('sendRegistrationOtp', () => {
  it('rejects an already registered phone even when requesting via email', async () => {
    await createUser(sequelize, { phone: '0901234567' });

    await expect(
      sendRegistrationOtp({
        channel: 'email',
        phone: '0901234567',
        email: 'free@example.com',
      }),
    ).rejects.toMatchObject({ code: 'PHONE_ALREADY_REGISTERED' });

    expect(await getTestOtp({
      userId: null,
      target: '0901234567',
      channel: 'sms',
      purpose: OTP_PURPOSE_REGISTER,
    })).toBeNull();
  });

  it('rejects an already registered email even when requesting via sms', async () => {
    await createUser(sequelize, { email: 'taken@example.com' });

    await expect(
      sendRegistrationOtp({
        channel: 'sms',
        phone: '0909999999',
        email: 'taken@example.com',
      }),
    ).rejects.toMatchObject({ code: 'EMAIL_ALREADY_REGISTERED' });
  });
});

describe('sendContactChangeOtp', () => {
  it('allows the owner to request a code for their current target', async () => {
    const user = await createUser(sequelize, { phone: '0901234567' });

    await expect(
      sendContactChangeOtp({ channel: 'sms', target: '0901234567', userId: user }),
    ).resolves.toMatchObject({ channel: 'sms' });

    expect(await getTestOtp({
      userId: user,
      target: '0901234567',
      channel: 'sms',
      purpose: 'change_phone',
    })).toMatchObject({ userId: user });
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
  it('scopes lookup by owner, target, purpose and channel', async () => {
    const user = await createUser(sequelize);
    const target = 'user@example.com';
    const expected = await createTestOtp({
      target,
      channel: 'email',
      purpose: OTP_PURPOSE_RESET_PASSWORD,
      userId: user,
    });
    await createTestOtp({
      target,
      channel: 'email',
      purpose: OTP_PURPOSE_RESET_PASSWORD,
      userId: null,
    });
    await createTestOtp({
      target,
      channel: 'email',
      purpose: OTP_PURPOSE_CHANGE_EMAIL,
      userId: user,
    });

    const found = await findLatestOtp({
      userId: user,
      target,
      channel: 'email',
      purpose: OTP_PURPOSE_RESET_PASSWORD,
    });

    expect(found?.id).toBe(expected.id);
    await expect(findLatestOtp({
      userId: user,
      target,
      channel: 'sms',
      purpose: OTP_PURPOSE_RESET_PASSWORD,
    })).resolves.toBeNull();
  });
});

describe('OTP validation helpers', () => {
  it('rejects consumed, expired and exhausted challenges', () => {
    const valid: OtpChallenge = {
      id: 'valid',
      userId: null,
      target: '0901234567',
      channel: 'sms',
      purpose: OTP_PURPOSE_REGISTER,
      codeHash: hashOtpCode('123456', env.auth.otp.hashPepper),
      attempts: 0,
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
      consumedAt: null,
    };
    const consumed = { ...valid, id: 'consumed', consumedAt: new Date() };
    const expired = { ...valid, id: 'expired', expiresAt: new Date(Date.now() - 1_000) };
    const exhausted = { ...valid, id: 'exhausted', attempts: env.auth.otp.maxAttempts };

    expect(errorCodeOf(() => assertOtpUsable(valid))).toBeUndefined();
    expect(errorCodeOf(() => assertOtpUsable(consumed))).toBe('OTP_INVALID');
    expect(errorCodeOf(() => assertOtpUsable(expired))).toBe('OTP_EXPIRED');
    expect(errorCodeOf(() => assertOtpUsable(exhausted))).toBe('OTP_TOO_MANY_ATTEMPTS');
  });

  it('increments failed attempts in Redis and verifies the hashed code', async () => {
    const code = '654321';
    const challenge = await createTestOtp({
      target: '0901234567',
      channel: 'sms',
      purpose: OTP_PURPOSE_REGISTER,
      userId: null,
      code,
    });

    expect(isOtpCodeValid(code, challenge)).toBe(true);
    expect(isOtpCodeValid('000000', challenge)).toBe(false);

    const attempts = await incrementFailedOtpAttempt(challenge);
    const stored = await getTestOtp({
      userId: null,
      target: '0901234567',
      channel: 'sms',
      purpose: OTP_PURPOSE_REGISTER,
    });

    expect(attempts).toBe(1);
    expect(stored?.attempts).toBe(1);
  });
});

describe('consumeOtpAfterCommit', () => {
  it('does not fail the committed operation when Redis consumption fails', async () => {
    const scope = {
      userId: null,
      target: '0901234567',
      channel: 'sms' as const,
      purpose: 'register' as const,
    };
    await createTestOtp({ ...scope, code: '123456' });
    const otp = await getTestOtp(scope);
    expect(otp).not.toBeNull();

    const reservationToken = await reserveValidOtp('123456', otp!);
    const consumeSpy = vi.spyOn(redis, 'eval').mockRejectedValueOnce(new Error('Redis unavailable'));

    try {
      await expect(consumeOtpAfterCommit(otp!, reservationToken)).resolves.toBeUndefined();
      expect(consumeSpy).toHaveBeenCalledOnce();
    } finally {
      consumeSpy.mockRestore();
    }
  });
});
