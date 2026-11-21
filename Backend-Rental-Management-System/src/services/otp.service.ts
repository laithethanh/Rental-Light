import { Op, type Transaction, type WhereOptions } from 'sequelize';
import { env } from '../config/env';
import { OtpCode, User } from '../models';
import type { OtpCodeAttributes, OtpCodeCreationAttributes, OtpPurpose } from '../models';
import type { ModelInstance } from '../models/types';
import { appError } from '../utils/AppError';
import { logger } from '../utils/logger';
import { generateOtpCode, hashOtpCode, maskOtpTarget, verifyOtpCode } from '../utils/otp';
import {
  buildOtpLookupWhere,
  latestCreatedAtForOwner,
} from '../utils/otpScope';
import { withTransactionRetry } from '../utils/transaction';
import { sendOtpEmail } from './email/email.service';
import { sendOtpSms } from './sms/sms.service';

export const OTP_PURPOSE_REGISTER = 'register';
export const OTP_PURPOSE_RESET_PASSWORD = 'reset_password';
export const OTP_PURPOSE_CHANGE_PHONE = 'change_phone';
export const OTP_PURPOSE_CHANGE_EMAIL = 'change_email';
const DAY_MS = 24 * 60 * 60 * 1000;

export type OtpCodeInstance = ModelInstance<
  OtpCodeAttributes,
  OtpCodeCreationAttributes
>;

export interface SendOtpInput {
  purpose: OtpPurpose;
  channel: 'sms' | 'email';
  target: string;
  /**
   * Chủ sở hữu OTP. `null` chỉ dành cho OTP đăng ký (tài khoản chưa tồn tại).
   * Các luồng gắn với tài khoản phải truyền userId đã xác thực từ server.
   */
  userId: number | null;
}

export interface SendOtpResult {
  channel: 'sms' | 'email';
  targetMasked: string;
  expiresIn: number;
  resendAfter: number;
}

export interface SendRegistrationOtpInput {
  channel: 'sms' | 'email';
  target: string;
}

export type SendRegistrationOtpResult = SendOtpResult;

export interface SendPasswordResetOtpInput {
  channel: 'sms' | 'email';
  target: string;
  userId: number;
}

export interface SendContactChangeOtpInput {
  channel: 'sms' | 'email';
  target: string;
  userId: number;
}

export interface FindLatestOtpInput {
  userId: number | null;
  target: string;
  channel?: 'sms' | 'email';
  purpose: OtpPurpose;
  transaction?: Transaction;
  lockForUpdate?: boolean;
}

const assertTargetAvailable = async (
  channel: 'sms' | 'email',
  target: string,
  excludeUserId?: number,
): Promise<void> => {
  if (channel === 'sms') {
    const where =
      excludeUserId === undefined
        ? { phone: target }
        : { phone: target, id: { [Op.ne]: excludeUserId } };
    const existingPhone = await User.findOne({ where });

    if (existingPhone !== null) {
      throw appError('PHONE_ALREADY_REGISTERED');
    }

    return;
  }

  const where =
    excludeUserId === undefined
      ? { email: target }
      : { email: target, id: { [Op.ne]: excludeUserId } };
  const existingEmail = await User.findOne({ where });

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

const assertDailySendLimit = async (
  target: string,
  purpose: OtpPurpose,
  now: Date,
  transaction: Transaction,
): Promise<void> => {
  const windowStart = new Date(now.getTime() - DAY_MS);

  const sentCount = await OtpCode.count({
    where: {
      target,
      purpose,
      createdAt: { [Op.gte]: windowStart },
    },
    transaction,
  });

  if (sentCount < env.auth.otp.maxSendsPerTargetPerDay) {
    return;
  }

  const oldestSend = (await OtpCode.findOne({
    where: {
      target,
      purpose,
      createdAt: { [Op.gte]: windowStart },
    },
    order: [['createdAt', 'ASC']],
    transaction,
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

export const sendOtp = async (input: SendOtpInput): Promise<SendOtpResult> => {
  const { otpRecord, code } = await withTransactionRetry(async (transaction) => {
    const now = new Date();

    // Khoá toàn bộ dải index (target, purpose) để kiểm tra cooldown + hạn mức
    // và tạo OTP mới một cách nguyên tử giữa các request đồng thời.
    // Cooldown và việc vô hiệu hoá OTP cũ được lọc thêm theo userId để OTP của
    // tài khoản này không ảnh hưởng tới tài khoản khác dùng cùng target.
    const lockedRows = (await OtpCode.findAll({
      where: { target: input.target, purpose: input.purpose },
      attributes: ['id', 'userId', 'createdAt'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as OtpCodeInstance[];

    const latestCreatedAt = latestCreatedAtForOwner(lockedRows, input.userId);

    assertResendCooldown(latestCreatedAt, now);
    await assertDailySendLimit(input.target, input.purpose, now, transaction);

    const nextCode = generateOtpCode();
    const codeHash = hashOtpCode(nextCode, env.auth.otp.hashPepper);
    const expiresAt = new Date(now.getTime() + env.auth.otp.ttlSeconds * 1000);

    const record = (await OtpCode.create(
      {
        userId: input.userId,
        target: input.target,
        channel: input.channel,
        purpose: input.purpose,
        codeHash,
        attempts: 0,
        expiresAt,
        consumedAt: null,
      },
      { transaction },
    )) as OtpCodeInstance;

    await OtpCode.update(
      { consumedAt: now },
      {
        where: {
          userId: input.userId,
          target: input.target,
          purpose: input.purpose,
          consumedAt: null,
          id: { [Op.ne]: record.id },
        },
        transaction,
      },
    );

    return { otpRecord: record, code: nextCode };
  });

  try {
    await deliverOtp(input.channel, input.target, code);
  } catch {
    await otpRecord.update({ consumedAt: new Date() });
    logger.error('otp_delivery_failed', {
      channel: input.channel,
      purpose: input.purpose,
    });
    throw appError('OTP_DELIVERY_FAILED');
  }

  return {
    channel: input.channel,
    targetMasked: maskOtpTarget(input.channel, input.target),
    expiresIn: env.auth.otp.ttlSeconds,
    resendAfter: env.auth.otp.resendCooldownSeconds,
  };
};

export const sendRegistrationOtp = async (
  input: SendRegistrationOtpInput,
): Promise<SendRegistrationOtpResult> => {
  await assertTargetAvailable(input.channel, input.target);

  return sendOtp({
    purpose: OTP_PURPOSE_REGISTER,
    channel: input.channel,
    target: input.target,
    userId: null,
  });
};

export const sendPasswordResetOtp = (
  input: SendPasswordResetOtpInput,
): Promise<SendOtpResult> =>
  sendOtp({
    purpose: OTP_PURPOSE_RESET_PASSWORD,
    channel: input.channel,
    target: input.target,
    userId: input.userId,
  });

export const contactChangePurposeFor = (channel: 'sms' | 'email'): OtpPurpose =>
  channel === 'sms' ? OTP_PURPOSE_CHANGE_PHONE : OTP_PURPOSE_CHANGE_EMAIL;

export const sendContactChangeOtp = async (
  input: SendContactChangeOtpInput,
): Promise<SendOtpResult> => {
  await assertTargetAvailable(input.channel, input.target, input.userId);

  return sendOtp({
    purpose: contactChangePurposeFor(input.channel),
    channel: input.channel,
    target: input.target,
    userId: input.userId,
  });
};

export const findLatestOtp = async (
  input: FindLatestOtpInput,
): Promise<OtpCodeInstance | null> => {
  const where = buildOtpLookupWhere({
    userId: input.userId,
    target: input.target,
    channel: input.channel,
    purpose: input.purpose,
  }) as WhereOptions<OtpCodeAttributes>;

  const otp = await OtpCode.findOne({
    where,
    order: [['createdAt', 'DESC']],
    ...(input.transaction !== undefined ? { transaction: input.transaction } : {}),
    ...(input.transaction !== undefined && input.lockForUpdate === true
      ? { lock: input.transaction.LOCK.UPDATE }
      : {}),
  });

  return otp as OtpCodeInstance | null;
};

export const assertOtpUsable = (otp: OtpCodeInstance): void => {
  if (otp.consumedAt !== null) {
    throw appError('OTP_INVALID');
  }

  if (otp.expiresAt.getTime() <= Date.now()) {
    throw appError('OTP_EXPIRED');
  }

  if (otp.attempts >= env.auth.otp.maxAttempts) {
    throw appError('OTP_TOO_MANY_ATTEMPTS');
  }
};

export const incrementFailedOtpAttempt = async (
  otp: OtpCodeInstance,
  transaction: Transaction,
): Promise<number> => {
  const nextAttempts = otp.attempts + 1;

  await otp.increment('attempts', { by: 1, transaction });
  return nextAttempts;
};

export const isOtpCodeValid = (code: string, otp: OtpCodeInstance): boolean =>
  verifyOtpCode(code, otp.codeHash, env.auth.otp.hashPepper);
