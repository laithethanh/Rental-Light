import { UniqueConstraintError, type Transaction } from 'sequelize';
import { env } from '../config/env';
import { ROLE_NAMES, portalOfRoles, type ClientApp } from '../constants/rbac';
import { toPublicUser } from '../mappers/user.mapper';
import { resolveMediaUrl } from './media/media.service';
import {
  Role,
  SecurityEvent,
  User,
  UserRole,
  sequelize,
  type RoleScopeType,
} from '../models';
import type {
  RoleAttributes,
  RoleCreationAttributes,
  UserAttributes,
  UserCreationAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';
import type { AuthContext } from '../types/auth';
import type { PublicUser } from '../types/user';
import { AppError, appError } from '../utils/AppError';
import { logger } from '../utils/logger';
import { maskOtpTarget } from '../utils/otp';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { withTransactionRetry } from '../utils/transaction';
import { isUserActive } from '../utils/userStatus';
import { hashPassword, verifyPassword } from './password.service';
import { recordActivity } from './activityLog.service';
import {
  CONTACT_VERIFICATION_RELATED_TYPE,
  createNotification,
} from './notification.service';
import { getActiveRoleNames } from './rbac.service';
import { getAuthenticatedUser } from './user.service';
import {
  OTP_PURPOSE_REGISTER,
  OTP_PURPOSE_RESET_PASSWORD,
  assertOtpUsable,
  consumeOtpAfterCommit,
  findLatestOtp,
  releaseOtpReservation,
  reserveValidOtp,
  sendPasswordResetOtp,
  sendRegistrationOtp,
  type OtpCodeInstance,
  type SendRegistrationOtpInput,
  type SendRegistrationOtpResult,
} from './otp.service';
import {
  createSessionWithTokens,
  revokeAllSessions,
  revokeSession,
  revokeUserSessions,
  rotateSessionTokens,
  type IssuedTokens,
  type RequestContext,
} from './session.service';

export interface RegisterUserInput {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  otpCode: string;
  otpChannel: 'sms' | 'email';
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

export interface ForgotPasswordInput {
  identifier: string;
  identifierType: 'phone' | 'email';
}

export interface ForgotPasswordResult {
  expiresIn: number;
  resendAfter: number;
  /** Xem `SendOtpResult.devCode`: chỉ có ở dev khi gửi SMS qua provider console. */
  devCode?: string;
}

export interface ResetPasswordInput {
  identifier: string;
  identifierType: 'phone' | 'email';
  otpCode: string;
  newPassword: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface ChangePasswordResult {
  revokedSessions: number;
}

type UserInstance = ModelInstance<UserAttributes, UserCreationAttributes>;
type RoleInstance = ModelInstance<RoleAttributes, RoleCreationAttributes>;

const DUMMY_PASSWORD = 'dummy-password-for-timing-equalization';
let dummyPasswordHashPromise: Promise<string> | null = null;

const getDummyPasswordHash = (): Promise<string> => {
  dummyPasswordHashPromise ??= hashPassword(DUMMY_PASSWORD);
  return dummyPasswordHashPromise;
};

const recordLoginFailure = async (
  userId: number | null,
  identifier: string,
  context: RequestContext,
  reason: string,
  transaction: Transaction,
): Promise<void> => {
  const channel = identifier.includes('@') ? 'email' : 'sms';

  await SecurityEvent.create(
    {
      userId,
      sessionId: null,
      type: 'login_failed',
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      detail: { identifier: maskOtpTarget(channel, identifier), reason },
    },
    { transaction },
  );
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

export const requestOtp = (
  payload: SendRegistrationOtpInput,
): Promise<SendRegistrationOtpResult> => sendRegistrationOtp(payload);

const registerWithRole = async (
  input: RegisterUserInput,
  roleName: string,
  roleScope: RoleScopeType,
): Promise<RegisterUserResult> => {
  await assertUserNotExists(input.phone, input.email);

  const target = input.otpChannel === 'sms' ? input.phone : input.email;
  const transaction = await sequelize.transaction();
  let transactionCommitted = false;
  let otpToRelease: OtpCodeInstance | null = null;
  let otpReservation: string | null = null;

  try {
    const otp = await findLatestOtp({
      userId: null,
      target,
      channel: input.otpChannel,
      purpose: OTP_PURPOSE_REGISTER,
      transaction,
      lockForUpdate: true,
    });

    if (otp === null) {
      throw appError('OTP_INVALID');
    }

    assertOtpUsable(otp);
    otpToRelease = otp;
    otpReservation = await reserveValidOtp(input.otpCode, otp);

    const now = new Date();

    await assertUserNotExists(input.phone, input.email, transaction);

    const passwordHash = await hashPassword(input.password);

    const user = (await User.create(
      {
        fullName: input.fullName,
        phone: input.phone,
        email: input.email,
        password: passwordHash,
        avatarMediaId: null,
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

    const assignedRole = (await Role.findOne({
      where: { name: roleName, scopeType: roleScope },
      transaction,
    })) as RoleInstance | null;

    if (assignedRole === null) {
      throw new Error(`Role ${roleName} is not seeded`);
    }

    const assignment = (await UserRole.create(
      {
        userId: user.id,
        roleId: assignedRole.id,
        scopeType: roleScope,
        grantedBy: null,
        expiresAt: null,
        revokedAt: null,
      },
      { transaction },
    )) as unknown as { id: number };

    await recordActivity(
      {
        userId: user.id,
        actionType: 'role.assign',
        entityType: 'user_role',
        entityId: assignment.id,
        description: `Gán vai trò ${roleName} mặc định khi đăng ký tài khoản.`,
        newData: {
          userId: user.id,
          roleId: assignedRole.id,
          roleName,
          scopeType: roleScope,
        },
      },
      { transaction },
    );

    await createNotification(
      {
        userId: user.id,
        type: 'system',
        title: 'Xác minh thông tin liên hệ',
        message:
          input.otpChannel === 'sms'
            ? 'Bạn còn địa chỉ email chưa xác minh. Xác minh ngay để bảo vệ tài khoản và có thể thay đổi thông tin liên hệ khi cần.'
            : 'Bạn còn số điện thoại chưa xác minh. Xác minh ngay để bảo vệ tài khoản và có thể thay đổi thông tin liên hệ khi cần.',
        relatedType: CONTACT_VERIFICATION_RELATED_TYPE,
        relatedId: user.id,
      },
      transaction,
    );

    await transaction.commit();
    transactionCommitted = true;
    await consumeOtpAfterCommit(otp, otpReservation);

    return {
      user: toPublicUser(user, null),
      roles: [roleName],
    };
  } catch (error) {
    if (!transactionCommitted) {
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

export const register = (input: RegisterUserInput): Promise<RegisterUserResult> =>
  registerWithRole(input, ROLE_NAMES.TENANT, 'self');

export const registerLandlord = (input: RegisterUserInput): Promise<RegisterUserResult> =>
  registerWithRole(input, ROLE_NAMES.LANDLORD, 'self');

type LoginFailureReason =
  | 'unknown_identifier'
  | 'invalid_password_locked'
  | 'invalid_password'
  | 'temporary_lock'
  | 'account_locked'
  | 'wrong_portal';

type LoginAttemptResult =
  | { ok: true; user: UserInstance; roles: string[]; tokens: IssuedTokens }
  | { ok: false; error: AppError; reason: LoginFailureReason };

export const login = async (
  input: LoginInput,
  context: RequestContext,
  clientApp?: ClientApp | null,
): Promise<LoginResult> => {
  const attempt = await withTransactionRetry<LoginAttemptResult>(async (transaction) => {
    const user = (await User.findOne({
      where:
        input.identifierType === 'phone'
          ? { phone: input.identifier }
          : { email: input.identifier },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as UserInstance | null;

    const now = new Date();

    if (user === null) {
      const dummyHash = await getDummyPasswordHash();
      await verifyPassword(dummyHash, input.password).catch(() => false);
      await recordLoginFailure(
        null,
        input.identifier,
        context,
        'unknown_identifier',
        transaction,
      );

      return {
        ok: false,
        error: appError('AUTH_INVALID_CREDENTIALS'),
        reason: 'unknown_identifier',
      };
    }

    const passwordValid = await verifyPassword(user.password, input.password);

    if (!passwordValid) {
      const isCurrentlyLocked =
        user.lockedUntil !== null && user.lockedUntil.getTime() > now.getTime();

      if (isCurrentlyLocked) {
        await recordLoginFailure(
          user.id,
          input.identifier,
          context,
          'invalid_password_locked',
          transaction,
        );

        return {
          ok: false,
          error: appError('AUTH_INVALID_CREDENTIALS'),
          reason: 'invalid_password_locked',
        };
      }

      const nextFailedCount = user.failedLoginCount + 1;
      const shouldLock = nextFailedCount >= env.auth.loginLock.maxFailedAttempts;

      await user.update(
        shouldLock
          ? {
              failedLoginCount: 0,
              lockedUntil: new Date(
                now.getTime() + env.auth.loginLock.lockMinutes * 60 * 1000,
              ),
            }
          : { failedLoginCount: nextFailedCount },
        { transaction },
      );

      await recordLoginFailure(
        user.id,
        input.identifier,
        context,
        shouldLock ? 'temporary_lock' : 'invalid_password',
        transaction,
      );

      return {
        ok: false,
        error: appError('AUTH_INVALID_CREDENTIALS'),
        reason: shouldLock ? 'temporary_lock' : 'invalid_password',
      };
    }

    if (user.status === 'locked') {
      await recordLoginFailure(
        user.id,
        input.identifier,
        context,
        'account_locked',
        transaction,
      );

      return {
        ok: false,
        error: appError('AUTH_ACCOUNT_LOCKED'),
        reason: 'account_locked',
      };
    }

    // Mật khẩu đúng luôn được đăng nhập: khóa tạm chỉ chặn các lần thử sai,
    // tránh việc kẻ tấn công cố tình nhập sai để khóa tài khoản của người khác.
    const roles = await getActiveRoleNames(user.id);
    const portal = portalOfRoles(roles);

    if (
      clientApp !== undefined &&
      clientApp !== null &&
      (portal === 'mixed' || (portal !== null && portal !== clientApp))
    ) {
      await recordLoginFailure(
        user.id,
        input.identifier,
        context,
        'wrong_portal',
        transaction,
      );

      return {
        ok: false,
        error: appError('AUTH_WRONG_PORTAL'),
        reason: 'wrong_portal',
      };
    }

    await user.update(
      {
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: now,
      },
      { transaction },
    );

    const tokens = await createSessionWithTokens(user.id, context, transaction);

    await SecurityEvent.create(
      {
        userId: user.id,
        sessionId: tokens.sessionId,
        type: 'login',
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        detail: { sessionId: tokens.sessionId },
      },
      { transaction },
    );

    return { ok: true, user, roles, tokens };
  });

  if (!attempt.ok) {
    logger.warn('auth_login_failed', {
      identifierType: input.identifierType,
      reason: attempt.reason,
    });
    throw attempt.error;
  }

  logger.info('auth_login_succeeded', { identifierType: input.identifierType });

  return {
    user: toPublicUser(attempt.user, await resolveMediaUrl(attempt.user.avatarMediaId)),
    roles: attempt.roles,
    tokens: attempt.tokens,
  };
};

export const refresh = async (
  refreshToken: string | undefined,
  context: RequestContext,
  attemptKey: string | null,
): Promise<IssuedTokens> => {
  if (refreshToken === undefined || refreshToken === '') {
    throw appError('REFRESH_TOKEN_INVALID');
  }

  return rotateSessionTokens(refreshToken, context, attemptKey);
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

const findUserByIdentifier = async (
  identifier: string,
  identifierType: 'phone' | 'email',
): Promise<UserInstance | null> =>
  (await User.findOne({
    where: identifierType === 'phone' ? { phone: identifier } : { email: identifier },
  })) as UserInstance | null;

const isIdentifierVerified = (
  user: UserInstance,
  identifier: string,
  identifierType: 'phone' | 'email',
): boolean =>
  identifierType === 'phone'
    ? user.phone === identifier && user.phoneVerifiedAt !== null
    : user.email === identifier && user.emailVerifiedAt !== null;

export const forgotPassword = async (
  input: ForgotPasswordInput,
  clientApp?: ClientApp | null,
): Promise<ForgotPasswordResult> => {
  const user = await findUserByIdentifier(input.identifier, input.identifierType);
  let devCode: string | undefined;

  if (
    user !== null &&
    isUserActive(user) &&
    isIdentifierVerified(user, input.identifier, input.identifierType)
  ) {
    const portal = portalOfRoles(await getActiveRoleNames(user.id));
    const portalMatches = clientApp === undefined || clientApp === null || portal === clientApp;

    if (portalMatches) {
      const channel = input.identifierType === 'phone' ? 'sms' : 'email';

      try {
        const result = await sendPasswordResetOtp({
          channel,
          target: input.identifier,
          userId: user.id,
        });
        devCode = result.devCode;
      } catch {
        logger.error('password_reset_otp_delivery_failed', { channel });
      }
    }
  }

  return {
    expiresIn: env.auth.otp.ttlSeconds,
    resendAfter: env.auth.otp.resendCooldownSeconds,
    ...(devCode !== undefined ? { devCode } : {}),
  };
};

type ResetPasswordOutcome = { ok: true } | { ok: false; error: AppError };

export const resetPassword = async (
  input: ResetPasswordInput,
  context: RequestContext,
): Promise<void> => {
  const channel = input.identifierType === 'phone' ? 'sms' : 'email';
  const otpReservationState: { current: { otp: OtpCodeInstance; token: string } | null } = {
    current: null,
  };
  let transactionCommitted = false;

  let outcome: ResetPasswordOutcome;
  try {
    outcome = await withTransactionRetry<ResetPasswordOutcome>(async (transaction) => {
    const user = (await User.findOne({
      where:
        input.identifierType === 'phone'
          ? { phone: input.identifier }
          : { email: input.identifier },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as UserInstance | null;

    if (user === null) {
      const dummyHash = await getDummyPasswordHash();
      await verifyPassword(dummyHash, input.newPassword).catch(() => false);

      return { ok: false, error: appError('OTP_INVALID') };
    }

    // Chỉ cho đặt lại mật khẩu qua kênh đã xác minh và vẫn thuộc đúng tài khoản.
    if (!isIdentifierVerified(user, input.identifier, input.identifierType)) {
      return { ok: false, error: appError('OTP_INVALID') };
    }

    const otp = otpReservationState.current?.otp ?? (await findLatestOtp({
      userId: user.id,
      target: input.identifier,
      channel,
      purpose: OTP_PURPOSE_RESET_PASSWORD,
    }));

    if (otp === null) return { ok: false, error: appError('OTP_INVALID') };
    if (otpReservationState.current === null) assertOtpUsable(otp);

    if (otpReservationState.current === null) {
      const token = await reserveValidOtp(input.otpCode, otp);
      otpReservationState.current = { otp, token };
    }

    if (!isUserActive(user)) {
      return { ok: false, error: appError('ACCOUNT_NOT_ACTIVE') };
    }

    const isSamePassword = await verifyPassword(user.password, input.newPassword);

    if (isSamePassword) {
      return { ok: false, error: appError('PASSWORD_UNCHANGED') };
    }

    const passwordHash = await hashPassword(input.newPassword);

    await user.update(
      {
        password: passwordHash,
        failedLoginCount: 0,
        lockedUntil: null,
      },
      { transaction },
    );

    await revokeUserSessions(user.id, context, {
      reason: 'password_change',
      transaction,
    });

    return { ok: true };
    });
    transactionCommitted = true;
  } catch (error) {
    if (!transactionCommitted && otpReservationState.current !== null) {
      await releaseOtpReservation(
        otpReservationState.current.otp,
        otpReservationState.current.token,
      ).catch(() => undefined);
    }
    throw error;
  }

  if (!outcome.ok) {
    if (otpReservationState.current !== null) {
      await releaseOtpReservation(
        otpReservationState.current.otp,
        otpReservationState.current.token,
      ).catch(() => undefined);
    }
    throw outcome.error;
  }

  if (otpReservationState.current !== null) {
    await consumeOtpAfterCommit(
      otpReservationState.current.otp,
      otpReservationState.current.token,
    );
  }
};

type ChangePasswordOutcome =
  | { ok: true; revokedSessions: number }
  | { ok: false; error: AppError };

export const changePassword = async (
  auth: AuthContext,
  input: ChangePasswordInput,
  context: RequestContext,
): Promise<ChangePasswordResult> => {
  const outcome = await withTransactionRetry<ChangePasswordOutcome>(async (transaction) => {
    const user = await getAuthenticatedUser(auth.userId, {
      transaction,
      lockForUpdate: true,
    });

    const currentPasswordValid = await verifyPassword(
      user.password,
      input.currentPassword,
    );

    if (!currentPasswordValid) {
      return { ok: false, error: appError('PASSWORD_INCORRECT') };
    }

    if (!isUserActive(user)) {
      return { ok: false, error: appError('ACCOUNT_NOT_ACTIVE') };
    }

    const isSamePassword = await verifyPassword(user.password, input.newPassword);

    if (isSamePassword) {
      return { ok: false, error: appError('PASSWORD_UNCHANGED') };
    }

    const passwordHash = await hashPassword(input.newPassword);

    await user.update({ password: passwordHash }, { transaction });

    const revokedSessions = await revokeUserSessions(auth.userId, context, {
      reason: 'password_change',
      excludeSessionId: auth.sessionId,
      transaction,
    });

    return { ok: true, revokedSessions };
  });

  if (!outcome.ok) {
    throw outcome.error;
  }

  return { revokedSessions: outcome.revokedSessions };
};
