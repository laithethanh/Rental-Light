import { UniqueConstraintError, type Transaction } from 'sequelize';
import { env } from '../config/env';
import { OtpCode, Role, User, UserRole, sequelize } from '../models';
import type {
  OtpCodeAttributes,
  OtpCodeCreationAttributes,
  RoleAttributes,
  RoleCreationAttributes,
  UserAttributes,
  UserCreationAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';
import { AppError, appError } from '../utils/AppError';
import { verifyOtpCode } from '../utils/otp';
import { hashPassword } from './password.service';
import {
  sendRegistrationOtp,
  type SendRegistrationOtpInput,
  type SendRegistrationOtpResult,
} from './otp.service';

const OTP_PURPOSE_REGISTER = 'register';
const TENANT_ROLE_NAME = 'tenant';
const TENANT_ROLE_SCOPE = 'self';

export interface RegisterUserInput {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  otpCode: string;
  otpChannel: 'sms' | 'email';
}

export interface PublicUser {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  status: UserAttributes['status'];
  phoneVerifiedAt: Date | null;
  emailVerifiedAt: Date | null;
}

export interface RegisterUserResult {
  user: PublicUser;
  roles: string[];
}

type PublicUserSource = Pick<
  UserAttributes,
  'id' | 'fullName' | 'phone' | 'email' | 'status' | 'phoneVerifiedAt' | 'emailVerifiedAt'
>;

type OtpCodeInstance = ModelInstance<OtpCodeAttributes, OtpCodeCreationAttributes>;
type UserInstance = ModelInstance<UserAttributes, UserCreationAttributes>;
type RoleInstance = ModelInstance<RoleAttributes, RoleCreationAttributes>;

const toPublicUser = (user: PublicUserSource): PublicUser => ({
  id: user.id,
  fullName: user.fullName,
  phone: user.phone,
  email: user.email,
  status: user.status,
  phoneVerifiedAt: user.phoneVerifiedAt,
  emailVerifiedAt: user.emailVerifiedAt,
});

const assertUserNotExists = async (
  phone: string,
  email: string,
  transaction?: Transaction,
): Promise<void> => {
  const existingPhone = await User.findOne({ where: { phone }, transaction });

  if (existingPhone !== null) {
    throw appError('PHONE_ALREADY_REGISTERED');
  }

  const existingEmail = await User.findOne({ where: { email }, transaction });

  if (existingEmail !== null) {
    throw appError('EMAIL_ALREADY_REGISTERED');
  }
};

const mapUniqueConstraintError = (error: UniqueConstraintError): AppError => {
  const fields = Object.keys(error.fields ?? {});
  const sqlMessage =
    (error.parent as { sqlMessage?: string } | undefined)?.sqlMessage ?? '';
  const fingerprint = `${fields.join(' ')} ${sqlMessage}`.toLowerCase();

  if (fingerprint.includes('phone')) {
    return appError('PHONE_ALREADY_REGISTERED');
  }

  if (fingerprint.includes('email')) {
    return appError('EMAIL_ALREADY_REGISTERED');
  }

  return appError('DUPLICATE_RESOURCE');
};

const assertOtpUsable = (otp: OtpCodeInstance): void => {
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

const incrementFailedOtpAttempt = async (
  otp: OtpCodeInstance,
  transaction: Transaction,
): Promise<number> => {
  const nextAttempts = otp.attempts + 1;

  await otp.increment('attempts', { by: 1, transaction });
  return nextAttempts;
};

export const requestOtp = (
  payload: SendRegistrationOtpInput,
): Promise<SendRegistrationOtpResult> => sendRegistrationOtp(payload);

export const register = async (input: RegisterUserInput): Promise<RegisterUserResult> => {
  await assertUserNotExists(input.phone, input.email);

  const target = input.otpChannel === 'sms' ? input.phone : input.email;
  const passwordHash = await hashPassword(input.password);
  const transaction = await sequelize.transaction();
  let transactionCommitted = false;

  try {
    const otp = (await OtpCode.findOne({
      where: {
        target,
        channel: input.otpChannel,
        purpose: OTP_PURPOSE_REGISTER,
      },
      order: [['createdAt', 'DESC']],
      lock: transaction.LOCK.UPDATE,
      transaction,
    })) as OtpCodeInstance | null;

    if (otp === null) {
      throw appError('OTP_INVALID');
    }

    assertOtpUsable(otp);

    if (!verifyOtpCode(input.otpCode, otp.codeHash, env.auth.otp.hashPepper)) {
      const nextAttempts = await incrementFailedOtpAttempt(otp, transaction);

      await transaction.commit();
      transactionCommitted = true;

      throw appError(
        nextAttempts >= env.auth.otp.maxAttempts ? 'OTP_TOO_MANY_ATTEMPTS' : 'OTP_INVALID',
      );
    }

    const now = new Date();
    otp.consumedAt = now;
    await otp.save({ transaction });

    await assertUserNotExists(input.phone, input.email, transaction);

    const user = (await User.create(
      {
        fullName: input.fullName,
        phone: input.phone,
        email: input.email,
        password: passwordHash,
        avatar: null,
        status: 'active',
        phoneVerifiedAt: input.otpChannel === 'sms' ? now : null,
        emailVerifiedAt: input.otpChannel === 'email' ? now : null,
        lastLoginAt: null,
        failedLoginCount: 0,
        lockedUntil: null,
        deletedAt: null,
      },
      { transaction },
    )) as UserInstance;

    const tenantRole = (await Role.findOne({
      where: { name: TENANT_ROLE_NAME, scopeType: TENANT_ROLE_SCOPE },
      transaction,
    })) as RoleInstance | null;

    if (tenantRole === null) {
      throw new Error('Tenant role is not seeded');
    }

    await UserRole.create(
      {
        userId: user.id,
        roleId: tenantRole.id,
        scopeType: TENANT_ROLE_SCOPE,
        houseId: null,
        grantedBy: null,
        expiresAt: null,
        revokedAt: null,
      },
      { transaction },
    );

    await transaction.commit();
    transactionCommitted = true;

    return {
      user: toPublicUser(user),
      roles: [TENANT_ROLE_NAME],
    };
  } catch (error) {
    if (!transactionCommitted) {
      await transaction.rollback();
    }

    if (error instanceof UniqueConstraintError) {
      throw mapUniqueConstraintError(error);
    }

    throw error;
  }
};

export const login = async (_payload: unknown): Promise<void> => {};

export const refresh = async (_payload: unknown): Promise<void> => {};

export const logout = async (_payload: unknown): Promise<void> => {};

export const logoutAll = async (_payload: unknown): Promise<void> => {};
