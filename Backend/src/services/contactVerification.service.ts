import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import { sequelize, User } from '../models';
import type { UserAttributes } from '../models';
import { toPublicUser } from '../mappers/user.mapper';
import { resolveMediaUrl } from './media/media.service';
import type { ContactChangeChannel, PublicUser } from '../types/user';
import { appError } from '../utils/AppError';
import { maskOtpTarget } from '../utils/otp';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { assertUserActive } from '../utils/userStatus';
import { recordActivity } from './activityLog.service';
import { markContactVerificationNotificationsRead } from './notification.service';
import {
  assertOtpUsable,
  contactVerifyPurposeFor,
  consumeOtpAfterCommit,
  findLatestOtp,
  releaseOtpReservation,
  reserveValidOtp,
  sendContactVerifyOtp,
} from './otp.service';
import type { OtpCodeInstance, SendOtpResult } from './otp.service';
import { verifyPassword } from './password.service';
import type { RequestContext } from './session.service';
import { getAuthenticatedUser } from './user.service';

export interface ContactVerifyRequestInput {
  channel: ContactChangeChannel;
  target?: string;
  currentPassword?: string;
}

export interface ContactVerifyConfirmInput {
  channel: ContactChangeChannel;
  target?: string;
  otpCode: string;
}

export interface ConfirmContactVerificationResult {
  user: PublicUser;
}

const targetFieldFor = (channel: ContactChangeChannel): 'phone' | 'email' =>
  channel === 'sms' ? 'phone' : 'email';

const currentTargetOf = (
  user: Pick<UserAttributes, 'phone' | 'email'>,
  channel: ContactChangeChannel,
): string | null => (channel === 'sms' ? user.phone : user.email);

const verifiedAtOf = (
  user: Pick<UserAttributes, 'phoneVerifiedAt' | 'emailVerifiedAt'>,
  channel: ContactChangeChannel,
): Date | null => (channel === 'sms' ? user.phoneVerifiedAt : user.emailVerifiedAt);

const requestedTargetOf = (target: string | undefined): string | undefined => {
  const trimmed = target?.trim();
  return trimmed === undefined || trimmed === '' ? undefined : trimmed;
};

const hasUnverifiedContact = (
  user: Pick<UserAttributes, 'phone' | 'email' | 'phoneVerifiedAt' | 'emailVerifiedAt'>,
): boolean =>
  user.phoneVerifiedAt === null ||
  (user.email !== null && user.email !== '' && user.emailVerifiedAt === null);

const assertTargetAvailable = async (
  userId: number,
  channel: ContactChangeChannel,
  target: string,
  transaction?: Transaction,
): Promise<void> => {
  const field = targetFieldFor(channel);
  const conflictingUser = await User.findOne({
    where:
      field === 'phone'
        ? { phone: target, id: { [Op.ne]: userId } }
        : { email: target, id: { [Op.ne]: userId } },
    transaction,
  });

  if (conflictingUser !== null) {
    throw appError(field === 'phone' ? 'PHONE_ALREADY_REGISTERED' : 'EMAIL_ALREADY_REGISTERED');
  }
};

export const requestContactVerifyOtp = async (
  userId: number,
  input: ContactVerifyRequestInput,
): Promise<SendOtpResult> => {
  const user = await getAuthenticatedUser(userId);
  assertUserActive(user);

  const field = targetFieldFor(input.channel);
  const currentTarget = currentTargetOf(user, input.channel);

  if (currentTarget === null || currentTarget === '') {
    throw appError('EMAIL_NOT_SET');
  }

  if (verifiedAtOf(user, input.channel) !== null) {
    throw appError(field === 'phone' ? 'PHONE_ALREADY_VERIFIED' : 'EMAIL_ALREADY_VERIFIED');
  }

  const requestedTarget = requestedTargetOf(input.target);
  const target = requestedTarget ?? currentTarget;

  if (target !== currentTarget) {
    if (input.currentPassword === undefined || input.currentPassword === '') {
      throw appError('PASSWORD_REQUIRED');
    }

    const passwordMatches = await verifyPassword(user.password, input.currentPassword);

    if (!passwordMatches) {
      throw appError('PASSWORD_INCORRECT');
    }

    await assertTargetAvailable(userId, input.channel, target);
  }

  return sendContactVerifyOtp({
    channel: input.channel,
    target,
    userId,
  });
};

export const confirmContactVerification = async (
  userId: number,
  input: ContactVerifyConfirmInput,
  context: RequestContext,
): Promise<ConfirmContactVerificationResult> => {
  const transaction = await sequelize.transaction();
  let committed = false;
  let otpToRelease: OtpCodeInstance | null = null;
  let otpReservation: string | null = null;

  try {
    const user = await getAuthenticatedUser(userId, { transaction, lockForUpdate: true });
    assertUserActive(user);

    const field = targetFieldFor(input.channel);
    const currentTarget = currentTargetOf(user, input.channel);

    if (currentTarget === null || currentTarget === '') {
      throw appError('EMAIL_NOT_SET');
    }

    if (verifiedAtOf(user, input.channel) !== null) {
      throw appError(field === 'phone' ? 'PHONE_ALREADY_VERIFIED' : 'EMAIL_ALREADY_VERIFIED');
    }

    const requestedTarget = requestedTargetOf(input.target);
    const target = requestedTarget ?? currentTarget;
    const isChanging = target !== currentTarget;

    const otp = await findLatestOtp({
      userId,
      target,
      channel: input.channel,
      purpose: contactVerifyPurposeFor(input.channel),
      transaction,
      lockForUpdate: true,
    });

    if (otp === null) {
      throw appError('OTP_INVALID');
    }

    assertOtpUsable(otp);
    otpToRelease = otp;
    otpReservation = await reserveValidOtp(input.otpCode, otp);

    if (isChanging) {
      await assertTargetAvailable(userId, input.channel, target, transaction);
    }

    const now = new Date();
    const updates: Partial<UserAttributes> = isChanging
      ? field === 'phone'
        ? { phone: target, phoneVerifiedAt: now }
        : { email: target, emailVerifiedAt: now }
      : field === 'phone'
        ? { phoneVerifiedAt: now }
        : { emailVerifiedAt: now };

    await user.update(updates, { transaction });

    if (!hasUnverifiedContact(user)) {
      await markContactVerificationNotificationsRead(userId, transaction);
    }

    await recordActivity(
      {
        userId,
        actionType: 'contact_verified',
        entityType: 'user',
        entityId: userId,
        description: isChanging
          ? field === 'phone'
            ? 'Đã xác thực và cập nhật số điện thoại.'
            : 'Đã xác thực và cập nhật địa chỉ email.'
          : field === 'phone'
            ? 'Đã xác thực số điện thoại.'
            : 'Đã xác thực địa chỉ email.',
        oldData: isChanging
          ? { [field]: maskOtpTarget(input.channel, currentTarget) }
          : undefined,
        newData: { [field]: maskOtpTarget(input.channel, target) },
        context,
      },
      { transaction },
    );

    await transaction.commit();
    committed = true;
    await consumeOtpAfterCommit(otp, otpReservation);

    return {
      user: toPublicUser(user, await resolveMediaUrl(user.avatarMediaId)),
    };
  } catch (error) {
    if (!committed) {
      await transaction.rollback();
      if (otpToRelease !== null && otpReservation !== null) {
        await releaseOtpReservation(otpToRelease, otpReservation).catch(() => undefined);
      }
    }

    if (error instanceof UniqueConstraintError) {
      throw mapUniqueConstraintError(error);
    }

    throw error;
  }
};
