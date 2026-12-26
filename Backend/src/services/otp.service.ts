import { randomUUID } from 'node:crypto';
import { Op, type Transaction } from 'sequelize';
import { env } from '../config/env';
import { User } from '../models';
import type { OtpPurpose, UserAttributes } from '../models';
import { appError } from '../utils/AppError';
import { logger } from '../utils/logger';
import { assertUserActive } from '../utils/userStatus';
import { generateOtpCode, hashOtpCode, maskOtpTarget, verifyOtpCode } from '../utils/otp';
import { sendOtpEmail } from './email/email.service';
import { sendOtpSms } from './sms/sms.service';
import { assertLandlordApproved } from './landlordAccess.service';
import {
  consumeReservedOtpChallenge,
  deleteOtpChallengesForAccount,
  getOtpChallenge,
  incrementOtpFailedAttempt,
  releaseOtpChallengeReservation,
  rollbackOtpChallenge,
  reserveOtpChallenge,
  saveOtpChallenge,
  type OtpChallenge,
} from './otp.store';

export const OTP_PURPOSE_REGISTER = 'register';
export const OTP_PURPOSE_RESET_PASSWORD = 'reset_password';
export const OTP_PURPOSE_CHANGE_PHONE = 'change_phone';
export const OTP_PURPOSE_CHANGE_EMAIL = 'change_email';
export const OTP_PURPOSE_VERIFY_PHONE = 'verify_phone';
export const OTP_PURPOSE_VERIFY_EMAIL = 'verify_email';
export const OTP_PURPOSE_BANK_ACCOUNT_CHANGE = 'bank_account_change';
export type OtpCodeInstance = OtpChallenge;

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
  /**
   * Mã OTP dạng rõ chỉ trả về ở môi trường dev khi gửi SMS qua provider
   * `console` để giao diện hiển thị và tự điền mã. Không bao giờ có ở production.
   */
  devCode?: string;
}

export interface SendRegistrationOtpInput {
  channel: 'sms' | 'email';
  phone: string;
  email: string;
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
  /** Retained for call-site compatibility; OTP state is no longer transaction-bound. */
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

export const shouldExposeDevOtpCode = (channel: SendOtpResult['channel']): boolean =>
  !env.isProduction && channel === 'sms' && env.sms.provider === 'console';

const deliverOtp = async (
  channel: 'sms' | 'email',
  target: string,
  code: string,
  purpose: OtpPurpose,
): Promise<void> => {
  if (channel === 'sms') {
    await sendOtpSms(target, code, env.auth.otp.ttlSeconds, purpose);
    return;
  }

  await sendOtpEmail(target, code, env.auth.otp.ttlSeconds, purpose);
};

export const sendOtp = async (input: SendOtpInput): Promise<SendOtpResult> => {
  if (input.channel === 'sms' && env.sms.provider === 'disabled') {
    throw appError('OTP_CHANNEL_UNAVAILABLE');
  }

  const now = new Date();
  const code = generateOtpCode();
  const otpRecord: OtpCodeInstance = {
    id: randomUUID(),
    userId: input.userId,
    target: input.target,
    channel: input.channel,
    purpose: input.purpose,
    codeHash: hashOtpCode(code, env.auth.otp.hashPepper),
    attempts: 0,
    expiresAt: new Date(now.getTime() + env.auth.otp.ttlSeconds * 1000),
    createdAt: now,
    consumedAt: null,
  };

  const admission = await saveOtpChallenge(
    {
      userId: input.userId,
      target: input.target,
      channel: input.channel,
      purpose: input.purpose,
    },
    otpRecord,
  );

  if (!admission.accepted) {
    throw appError(
      admission.reason === 'cooldown' ? 'OTP_RESEND_TOO_SOON' : 'OTP_SEND_LIMIT_EXCEEDED',
      { retryAfterSeconds: admission.retryAfterSeconds },
    );
  }

  try {
    await deliverOtp(input.channel, input.target, code, input.purpose);
  } catch {
    try {
      await rollbackOtpChallenge(otpRecord, admission.cooldownUntilMs);
    } catch {
      logger.error('otp_delivery_rollback_failed', {
        channel: input.channel,
        purpose: input.purpose,
      });
    }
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
    ...(shouldExposeDevOtpCode(input.channel) ? { devCode: code } : {}),
  };
};

export const sendRegistrationOtp = async (
  input: SendRegistrationOtpInput,
): Promise<SendRegistrationOtpResult> => {
  const [existingPhone, existingEmail] = await Promise.all([
    User.findOne({ where: { phone: input.phone } }),
    User.findOne({ where: { email: input.email } }),
  ]);

  if (existingPhone !== null) {
    throw appError('PHONE_ALREADY_REGISTERED');
  }

  if (existingEmail !== null) {
    throw appError('EMAIL_ALREADY_REGISTERED');
  }

  return sendOtp({
    purpose: OTP_PURPOSE_REGISTER,
    channel: input.channel,
    target: input.channel === 'sms' ? input.phone : input.email,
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

export const contactVerifyPurposeFor = (channel: 'sms' | 'email'): OtpPurpose =>
  channel === 'sms' ? OTP_PURPOSE_VERIFY_PHONE : OTP_PURPOSE_VERIFY_EMAIL;

export const sendContactVerifyOtp = async (
  input: SendContactChangeOtpInput,
): Promise<SendOtpResult> =>
  sendOtp({
    purpose: contactVerifyPurposeFor(input.channel),
    channel: input.channel,
    target: input.target,
    userId: input.userId,
  });

/**
 * G��-i OTP xA�c th���c l���i cho thao tA�c thay �`��i tA�i kho���n ngA�n hA�ng.
 * OA�y lA� lu��"ng nh���y c���m: ch��% g��-i t��>i s��` �`i���n tho���i �`A� xA�c th���c c��a ch��nh ch��
 * tA�i kho���n, khA'ng nh��-n target t��� client.
 */
export const sendBankAccountChangeOtp = async (userId: number): Promise<SendOtpResult> => {
  const user = (await User.findByPk(userId)) as unknown as UserAttributes | null;

  if (user === null) {
    throw appError('UNAUTHENTICATED');
  }

  assertUserActive(user);

  if (user.phone === null || user.phone === '' || user.phoneVerifiedAt === null) {
    throw appError('PHONE_NOT_VERIFIED');
  }

  // Do not send a paid OTP to an account that cannot perform bank-account changes.
  await assertLandlordApproved(userId);

  return sendOtp({
    purpose: OTP_PURPOSE_BANK_ACCOUNT_CHANGE,
    channel: 'sms',
    target: user.phone,
    userId,
  });
};

export const findLatestOtp = async (
  input: FindLatestOtpInput,
): Promise<OtpCodeInstance | null> => {
  const scope = {
    userId: input.userId,
    target: input.target,
    purpose: input.purpose,
  };

  if (input.channel !== undefined) {
    return getOtpChallenge({ ...scope, channel: input.channel });
  }

  const [sms, email] = await Promise.all([
    getOtpChallenge({ ...scope, channel: 'sms' }),
    getOtpChallenge({ ...scope, channel: 'email' }),
  ]);
  if (sms === null) return email;
  if (email === null) return sms;
  return sms.createdAt.getTime() >= email.createdAt.getTime() ? sms : email;
};

export const assertOtpUsable = (otp: OtpCodeInstance): void => {
  if (otp.consumedAt !== null) {
    throw appError('OTP_INVALID');
  }

  if (otp.reservedUntil !== undefined && otp.reservedUntil > Date.now()) {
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
  _transaction?: Transaction,
): Promise<number> => {
  const attempts = await incrementOtpFailedAttempt(otp);
  if (attempts < 0) {
    throw appError('OTP_INVALID');
  }
  return attempts;
};

export const isOtpCodeValid = (code: string, otp: OtpCodeInstance): boolean =>
  verifyOtpCode(code, otp.codeHash, env.auth.otp.hashPepper);

export const reserveValidOtp = async (
  code: string,
  otp: OtpCodeInstance,
): Promise<string> => {
  if (!isOtpCodeValid(code, otp)) {
    const nextAttempts = await incrementFailedOtpAttempt(otp);
    throw appError(
      nextAttempts >= env.auth.otp.maxAttempts ? 'OTP_TOO_MANY_ATTEMPTS' : 'OTP_INVALID',
    );
  }

  const reservationToken = await reserveOtpChallenge(otp);
  if (reservationToken === null) {
    throw appError('OTP_INVALID');
  }

  return reservationToken;
};

export const consumeOtp = async (
  otp: OtpCodeInstance,
  reservationToken: string,
): Promise<void> => {
  const consumed = await consumeReservedOtpChallenge(otp, reservationToken);
  if (!consumed) {
    throw appError('OTP_INVALID');
  }
};

/**
 * Consume an OTP after the database transaction has committed.
 * A Redis failure must not turn an already-committed business operation into
 * an API error; the reservation remains unusable until the challenge expires.
 */
export const consumeOtpAfterCommit = async (
  otp: OtpCodeInstance,
  reservationToken: string,
): Promise<void> => {
  try {
    await consumeOtp(otp, reservationToken);
  } catch (error) {
    logger.error('otp_consume_failed_after_commit', {
      purpose: otp.purpose,
      channel: otp.channel,
      operation: 'consume_after_commit',
      errorType: error instanceof Error ? error.name : 'unknown',
    });
  }
};

export const releaseOtpReservation = (
  otp: OtpCodeInstance,
  reservationToken: string,
): Promise<void> => releaseOtpChallengeReservation(otp, reservationToken);

export { deleteOtpChallengesForAccount };
