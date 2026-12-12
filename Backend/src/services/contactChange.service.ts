import { Op, UniqueConstraintError } from 'sequelize';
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
import {
  assertOtpUsable,
  contactChangePurposeFor,
  consumeOtpAfterCommit,
  findLatestOtp,
  releaseOtpReservation,
  reserveValidOtp,
  sendContactChangeOtp,
} from './otp.service';
import type { OtpCodeInstance, SendOtpResult } from './otp.service';
import { verifyPassword } from './password.service';
import type { RequestContext } from './session.service';
import { getAuthenticatedUser } from './user.service';

export interface ContactChangeRequestInput {
  channel: ContactChangeChannel;
  target: string;
  currentPassword: string;
}

export interface ContactChangeConfirmInput {
  channel: ContactChangeChannel;
  target: string;
  otpCode: string;
}

export interface ConfirmContactChangeResult {
  user: PublicUser;
}

const targetFieldFor = (channel: ContactChangeChannel): 'phone' | 'email' =>
  channel === 'sms' ? 'phone' : 'email';

const maskedTarget = (channel: ContactChangeChannel, target: string | null): string | null =>
  target === null ? null : maskOtpTarget(channel, target);

const assertCurrentContactVerified = (
  user: Pick<UserAttributes, 'phone' | 'email' | 'phoneVerifiedAt' | 'emailVerifiedAt'>,
  channel: ContactChangeChannel,
): void => {
  const field = targetFieldFor(channel);
  const currentTarget = field === 'phone' ? user.phone : user.email;

  if (currentTarget === null || currentTarget === '') {
    return;
  }

  const verifiedAt = field === 'phone' ? user.phoneVerifiedAt : user.emailVerifiedAt;

  if (verifiedAt === null) {
    throw appError(field === 'phone' ? 'PHONE_NOT_VERIFIED' : 'EMAIL_NOT_VERIFIED');
  }
};

export const requestContactChangeOtp = async (
  userId: number,
  input: ContactChangeRequestInput,
): Promise<SendOtpResult> => {
  const user = await getAuthenticatedUser(userId);
  assertUserActive(user);

  const passwordMatches = await verifyPassword(user.password, input.currentPassword);

  if (!passwordMatches) {
    throw appError('PASSWORD_INCORRECT');
  }

  assertCurrentContactVerified(user, input.channel);

  const currentTarget = targetFieldFor(input.channel) === 'phone' ? user.phone : user.email;

  if (currentTarget === input.target) {
    throw appError('CONTACT_UNCHANGED');
  }

  return sendContactChangeOtp({
    channel: input.channel,
    target: input.target,
    userId,
  });
};

export const confirmContactChange = async (
  userId: number,
  input: ContactChangeConfirmInput,
  context: RequestContext,
): Promise<ConfirmContactChangeResult> => {
  const transaction = await sequelize.transaction();
  let committed = false;
  let otpToRelease: OtpCodeInstance | null = null;
  let otpReservation: string | null = null;

  try {
    const user = await getAuthenticatedUser(userId, { transaction, lockForUpdate: true });
    assertUserActive(user);

    const field = targetFieldFor(input.channel);
    const purpose = contactChangePurposeFor(input.channel);

    const otp = await findLatestOtp({
      userId,
      target: input.target,
      channel: input.channel,
      purpose,
      transaction,
      lockForUpdate: true,
    });

    if (otp === null) {
      throw appError('OTP_INVALID');
    }

    assertOtpUsable(otp);
    otpToRelease = otp;
    otpReservation = await reserveValidOtp(input.otpCode, otp);

    const currentTarget = field === 'phone' ? user.phone : user.email;

    if (currentTarget === input.target) {
      throw appError('CONTACT_UNCHANGED');
    }

    assertCurrentContactVerified(user, input.channel);

    const conflictingUser = await User.findOne({
      where:
        field === 'phone'
          ? { phone: input.target, id: { [Op.ne]: userId } }
          : { email: input.target, id: { [Op.ne]: userId } },
      transaction,
    });

    if (conflictingUser !== null) {
      throw appError(field === 'phone' ? 'PHONE_ALREADY_REGISTERED' : 'EMAIL_ALREADY_REGISTERED');
    }

    const now = new Date();
    const updates: Partial<UserAttributes> =
      field === 'phone'
        ? { phone: input.target, phoneVerifiedAt: now }
        : { email: input.target, emailVerifiedAt: now };

    await user.update(updates, { transaction });
    await recordActivity(
      {
        userId,
        actionType: 'contact_changed',
        entityType: 'user',
        entityId: userId,
        description:
          field === 'phone' ? 'Đã đổi số điện thoại.' : 'Đã đổi địa chỉ email.',
        oldData: { [field]: maskedTarget(input.channel, currentTarget) },
        newData: { [field]: maskedTarget(input.channel, input.target) },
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
