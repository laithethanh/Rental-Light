import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import { env } from '../config/env';
import { OtpCode, Role, SecurityEvent, User, UserRole, sequelize } from '../models';
import type {
  OtpCodeAttributes,
  OtpCodeCreationAttributes,
  RoleAttributes,
  RoleCreationAttributes,
  UserAttributes,
  UserCreationAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';
import type { AuthContext } from '../types/auth';
import { AppError, appError } from '../utils/AppError';
import { maskOtpTarget, verifyOtpCode } from '../utils/otp';
import { hashPassword, verifyPassword } from './password.service';
import {
  sendRegistrationOtp,
  type SendRegistrationOtpInput,
  type SendRegistrationOtpResult,
} from './otp.service';
import {
  createSessionWithTokens,
  revokeAllSessions,
  revokeSession,
  rotateSessionTokens,
  type IssuedTokens,
  type RequestContext,
} from './session.service';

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
  avatar: string | null;
  status: UserAttributes['status'];
  phoneVerifiedAt: Date | null;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
}

export interface RegisterUserResult {
  user: PublicUser;
  roles: string[];
}

export interface LoginInput {
  identifier: string;
  identifierType: 'phone' | 'email';
  password: string;
}

export interface LoginResult {
  user: PublicUser;
  roles: string[];
  tokens: IssuedTokens;
}

type PublicUserSource = Pick<
  UserAttributes,
  | 'id'
  | 'fullName'
  | 'phone'
  | 'email'
  | 'avatar'
  | 'status'
  | 'phoneVerifiedAt'
  | 'emailVerifiedAt'
  | 'lastLoginAt'
>;

type OtpCodeInstance = ModelInstance<OtpCodeAttributes, OtpCodeCreationAttributes>;
type UserInstance = ModelInstance<UserAttributes, UserCreationAttributes>;
type RoleInstance = ModelInstance<RoleAttributes, RoleCreationAttributes>;

const toPublicUser = (user: PublicUserSource): PublicUser => ({
  id: user.id,
  fullName: user.fullName,
  phone: user.phone,
  email: user.email,
  avatar: user.avatar,
  status: user.status,
  phoneVerifiedAt: user.phoneVerifiedAt,
  emailVerifiedAt: user.emailVerifiedAt,
  lastLoginAt: user.lastLoginAt,
});

const DUMMY_PASSWORD = 'dummy-password-for-timing-equalization';
let dummyPasswordHashPromise: Promise<string> | null = null;

const getDummyPasswordHash = (): Promise<string> => {
  dummyPasswordHashPromise ??= hashPassword(DUMMY_PASSWORD);
  return dummyPasswordHashPromise;
};

const getActiveRoleNames = async (userId: number): Promise<string[]> => {
  const assignments = await UserRole.findAll({
    where: {
      userId,
      revokedAt: null,
      [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: new Date() } }],
    },
    include: [{ model: Role, as: 'role', required: true }],
  });

  const names = assignments
    .map((assignment) => assignment.get('role') as RoleInstance | undefined)
    .map((role) => role?.name)
    .filter((name): name is string => typeof name === 'string');

  return names;
};

const recordLoginFailure = async (
  userId: number | null,
  identifier: string,
  context: RequestContext,
  reason: string,
): Promise<void> => {
  const channel = identifier.includes('@') ? 'email' : 'sms';

  await SecurityEvent.create({
    userId,
    sessionId: null,
    type: 'login_failed',
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
    detail: { identifier: maskOtpTarget(channel, identifier), reason },
  });
};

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

export const login = async (
  input: LoginInput,
  context: RequestContext,
): Promise<LoginResult> => {
  const now = new Date();
  const user = (await User.findOne({
    where:
      input.identifierType === 'phone'
        ? { phone: input.identifier }
        : { email: input.identifier },
  })) as UserInstance | null;

  if (user === null) {
    const dummyHash = await getDummyPasswordHash();
    await verifyPassword(dummyHash, input.password).catch(() => false);
    await recordLoginFailure(null, input.identifier, context, 'unknown_identifier');

    throw appError('AUTH_INVALID_CREDENTIALS');
  }

  if (user.lockedUntil !== null && user.lockedUntil.getTime() > now.getTime()) {
    throw appError('AUTH_TEMP_LOCKED', {
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 1000),
      ),
    });
  }

  if (user.status === 'locked') {
    await recordLoginFailure(user.id, input.identifier, context, 'account_locked');

    throw appError('AUTH_ACCOUNT_LOCKED');
  }

  const passwordValid = await verifyPassword(user.password, input.password);

  if (!passwordValid) {
    await user.increment('failedLoginCount', { by: 1 });
    await user.reload();

    const reachedLimit =
      user.failedLoginCount >= env.auth.loginLock.maxFailedAttempts;

    if (reachedLimit) {
      const lockedUntil = new Date(
        now.getTime() + env.auth.loginLock.lockMinutes * 60 * 1000,
      );
      await user.update({ lockedUntil });
      await recordLoginFailure(user.id, input.identifier, context, 'temporary_lock');

      throw appError('AUTH_TEMP_LOCKED', {
        retryAfterSeconds: env.auth.loginLock.lockMinutes * 60,
      });
    }

    await recordLoginFailure(user.id, input.identifier, context, 'invalid_password');

    throw appError('AUTH_INVALID_CREDENTIALS');
  }

  await user.update({
    failedLoginCount: 0,
    lockedUntil: null,
    lastLoginAt: now,
  });

  const tokens = await createSessionWithTokens(user.id, context);
  const roles = await getActiveRoleNames(user.id);

  await SecurityEvent.create({
    userId: user.id,
    sessionId: tokens.sessionId,
    type: 'login',
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
    detail: { sessionId: tokens.sessionId },
  });

  return {
    user: toPublicUser(user),
    roles,
    tokens,
  };
};

export const refresh = async (
  refreshToken: string | undefined,
  context: RequestContext,
): Promise<IssuedTokens> => {
  if (refreshToken === undefined || refreshToken === '') {
    throw appError('REFRESH_TOKEN_INVALID');
  }

  return rotateSessionTokens(refreshToken, context);
};

export const logout = async (
  auth: AuthContext,
  context: RequestContext,
): Promise<void> => {
  await revokeSession(auth.userId, auth.sessionId, context);
};

export const logoutAll = async (
  userId: number,
  context: RequestContext,
): Promise<number> => revokeAllSessions(userId, context);
