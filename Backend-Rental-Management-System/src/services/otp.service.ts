import { Op } from 'sequelize';
import { env } from '../config/env';
import { OtpCode, User } from '../models';
import type { OtpCodeAttributes, OtpCodeCreationAttributes } from '../models';
import type { ModelInstance } from '../models/types';
import { appError } from '../utils/AppError';
import { generateOtpCode, hashOtpCode, maskOtpTarget } from '../utils/otp';
import { sendOtpEmail } from './email/email.service';
import { sendOtpSms } from './sms/sms.service';

const OTP_PURPOSE_REGISTER = 'register';
const DAY_MS = 24 * 60 * 60 * 1000;

type OtpCodeInstance = ModelInstance<OtpCodeAttributes, OtpCodeCreationAttributes>;

export interface SendRegistrationOtpInput {
  channel: 'sms' | 'email';
  target: string;
}

export interface SendRegistrationOtpResult {
  channel: 'sms' | 'email';
  targetMasked: string;
  expiresIn: number;
  resendAfter: number;
}

const assertTargetAvailable = async (
  channel: 'sms' | 'email',
  target: string,
): Promise<void> => {
  if (channel === 'sms') {
    const existingPhone = await User.findOne({ where: { phone: target } });

    if (existingPhone !== null) {
      throw appError('PHONE_ALREADY_REGISTERED');
    }

    return;
  }

  const existingEmail = await User.findOne({ where: { email: target } });

  if (existingEmail !== null) {
    throw appError('EMAIL_ALREADY_REGISTERED');
  }
};

const assertResendCooldown = (latestCreatedAt: Date | undefined, now: Date): void => {
  if (latestCreatedAt === undefined) {
    return;
  }

  const cooldownMs = env.auth.otp.resendCooldownSeconds * 1000;
  const elapsedMs = now.getTime() - latestCreatedAt.getTime();

  if (elapsedMs < cooldownMs) {
    throw appError('OTP_RESEND_TOO_SOON', {
      retryAfterSeconds: Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000)),
    });
  }
};

const assertDailySendLimit = async (target: string, now: Date): Promise<void> => {
  const windowStart = new Date(now.getTime() - DAY_MS);

  const sentCount = await OtpCode.count({
    where: {
      target,
      purpose: OTP_PURPOSE_REGISTER,
      createdAt: { [Op.gte]: windowStart },
    },
  });

  if (sentCount < env.auth.otp.maxSendsPerTargetPerDay) {
    return;
  }

  const oldestSend = (await OtpCode.findOne({
    where: {
      target,
      purpose: OTP_PURPOSE_REGISTER,
      createdAt: { [Op.gte]: windowStart },
    },
    order: [['createdAt', 'ASC']],
  })) as OtpCodeInstance | null;

  const retryAfterSeconds =
    oldestSend === null
      ? Math.ceil(DAY_MS / 1000)
      : Math.max(1, Math.ceil((oldestSend.createdAt.getTime() + DAY_MS - now.getTime()) / 1000));

  throw appError('OTP_SEND_LIMIT_EXCEEDED', { retryAfterSeconds });
};

const deliverOtp = async (
  channel: 'sms' | 'email',
  target: string,
  code: string,
): Promise<void> => {
  if (channel === 'sms') {
    await sendOtpSms(target, code, env.auth.otp.ttlSeconds);
    return;
  }

  await sendOtpEmail(target, code, env.auth.otp.ttlSeconds);
};

export const sendRegistrationOtp = async (
  input: SendRegistrationOtpInput,
): Promise<SendRegistrationOtpResult> => {
  const now = new Date();

  await assertTargetAvailable(input.channel, input.target);

  const latestOtp = (await OtpCode.findOne({
    where: { target: input.target, purpose: OTP_PURPOSE_REGISTER },
    order: [['createdAt', 'DESC']],
  })) as OtpCodeInstance | null;

  assertResendCooldown(latestOtp?.createdAt, now);
  await assertDailySendLimit(input.target, now);

  const code = generateOtpCode();
  const codeHash = hashOtpCode(code, env.auth.otp.hashPepper);
  const expiresAt = new Date(now.getTime() + env.auth.otp.ttlSeconds * 1000);

  const otpRecord = (await OtpCode.create({
    target: input.target,
    channel: input.channel,
    purpose: OTP_PURPOSE_REGISTER,
    codeHash,
    attempts: 0,
    expiresAt,
    consumedAt: null,
  })) as OtpCodeInstance;

  try {
    await deliverOtp(input.channel, input.target, code);
  } catch (error) {
    await otpRecord.update({ consumedAt: new Date() });
    console.error('[otp] Failed to deliver OTP', error);
    throw appError('OTP_DELIVERY_FAILED');
  }

  await OtpCode.update(
    { consumedAt: now },
    {
      where: {
        target: input.target,
        purpose: OTP_PURPOSE_REGISTER,
        consumedAt: null,
        id: { [Op.ne]: otpRecord.id },
      },
    },
  );

  return {
    channel: input.channel,
    targetMasked: maskOtpTarget(input.channel, input.target),
    expiresIn: env.auth.otp.ttlSeconds,
    resendAfter: env.auth.otp.resendCooldownSeconds,
  };
};
