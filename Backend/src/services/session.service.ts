import { Op, type Transaction } from 'sequelize';
import { env } from '../config/env';
import {
  Notification,
  RefreshToken,
  SecurityEvent,
  Session,
  sequelize,
  type RefreshTokenAttributes,
  type RefreshTokenCreationAttributes,
  type SessionAttributes,
  type SessionCreationAttributes,
  type SessionRevokeReason,
  type SecurityEventType,
} from '../models';
import type { ModelInstance } from '../models/types';
import type { SessionSummary } from '../types/user';
import { AppError, appError } from '../utils/AppError';
import { generateRefreshToken, hashAttemptKey, hashRefreshToken } from '../utils/token';
import { withTransactionRetry } from '../utils/transaction';
import { classifyTokenReplay } from './session.replay';
import {
  getAccessTokenTtlSeconds,
  signAccessToken,
} from './token.service';

const DAY_MS = 24 * 60 * 60 * 1000;

type SessionInstance = ModelInstance<SessionAttributes, SessionCreationAttributes>;
type RefreshTokenInstance = ModelInstance<
  RefreshTokenAttributes,
  RefreshTokenCreationAttributes
>;

export interface RequestContext {
  userAgent: string | null;
  ipAddress: string | null;
}

export interface IssuedTokens {
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
  refreshTokenExpiresIn: number;
  sessionId: number;
}

interface SecurityEventInput {
  userId: number | null;
  sessionId: number | null;
  type: SecurityEventType;
  context: RequestContext;
  detail?: unknown;
}

export interface RevokeUserSessionsOptions {
  reason: SessionRevokeReason;
  excludeSessionId?: number;
  eventType?: SecurityEventType;
  transaction?: Transaction;
}

export interface RevokeOwnSessionResult {
  sessionId: number;
  revoked: boolean;
  alreadyRevoked: boolean;
  wasCurrent: boolean;
}

const addDays = (date: Date, days: number): Date =>
  new Date(date.getTime() + days * DAY_MS);

const toSeconds = (milliseconds: number): number =>
  Math.max(0, Math.floor(milliseconds / 1000));

const refreshExpiryFor = (now: Date, absoluteExpiresAt: Date): Date => {
  const slidingExpiry = addDays(now, env.auth.refreshToken.ttlDays);
  return new Date(Math.min(slidingExpiry.getTime(), absoluteExpiresAt.getTime()));
};

const recordSecurityEvent = async (
  input: SecurityEventInput,
  transaction: Transaction,
): Promise<void> => {
  await SecurityEvent.create(
    {
      userId: input.userId,
      sessionId: input.sessionId,
      type: input.type,
      ipAddress: input.context.ipAddress,
      userAgent: input.context.userAgent,
      detail: input.detail ?? null,
    },
    { transaction },
  );
};

const issueTokens = (
  userId: number,
  sessionId: number,
  refreshToken: string,
  refreshExpiresAt: Date,
  now: Date,
): IssuedTokens => ({
  accessToken: signAccessToken(userId, sessionId),
  accessTokenExpiresIn: getAccessTokenTtlSeconds(),
  refreshToken,
  refreshTokenExpiresIn: toSeconds(refreshExpiresAt.getTime() - now.getTime()),
  sessionId,
});

export const createSessionWithTokens = async (
  userId: number,
  context: RequestContext,
  externalTransaction?: Transaction,
): Promise<IssuedTokens> => {
  const now = new Date();
  const absoluteExpiresAt = addDays(now, env.auth.session.absoluteTtlDays);
  const refreshExpiresAt = refreshExpiryFor(now, absoluteExpiresAt);
  const refreshToken = generateRefreshToken();
  const transaction = externalTransaction ?? (await sequelize.transaction());
  const ownsTransaction = externalTransaction === undefined;
  let committed = false;

  try {
    const session = (await Session.create(
      {
        userId,
        userAgent: context.userAgent,
        ipAddress: context.ipAddress,
        absoluteExpiresAt,
        lastUsedAt: now,
        revokedAt: null,
        revokeReason: null,
      },
      { transaction },
    )) as SessionInstance;

    await RefreshToken.create(
      {
        userId,
        sessionId: session.id,
        tokenHash: hashRefreshToken(refreshToken),
        parentTokenId: null,
        replacedByTokenId: null,
        userAgent: context.userAgent,
        ipAddress: context.ipAddress,
        expiresAt: refreshExpiresAt,
        usedAt: null,
        revokedAt: null,
        revokeReason: null,
        reuseDetectedAt: null,
        graceAttemptHash: null,
      },
      { transaction },
    );

    if (ownsTransaction) {
      await transaction.commit();
      committed = true;
    }

    return issueTokens(userId, session.id, refreshToken, refreshExpiresAt, now);
  } catch (error) {
    if (ownsTransaction && !committed) {
      await transaction.rollback();
    }

    throw error;
  }
};

interface CreateRefreshTokenInput {
  userId: number;
  sessionId: number;
  parentTokenId: number | null;
  expiresAt: Date;
  context: RequestContext;
  graceAttemptHash: string | null;
}

type RotationResult =
  | { ok: true; tokens: IssuedTokens }
  | { ok: false; error: AppError };

const createRefreshTokenRow = async (
  input: CreateRefreshTokenInput,
  transaction: Transaction,
): Promise<{ token: string; row: RefreshTokenInstance }> => {
  const token = generateRefreshToken();
  const row = (await RefreshToken.create(
    {
      userId: input.userId,
      sessionId: input.sessionId,
      tokenHash: hashRefreshToken(token),
      parentTokenId: input.parentTokenId,
      replacedByTokenId: null,
      userAgent: input.context.userAgent,
      ipAddress: input.context.ipAddress,
      expiresAt: input.expiresAt,
      usedAt: null,
      revokedAt: null,
      revokeReason: null,
      reuseDetectedAt: null,
      graceAttemptHash: input.graceAttemptHash,
    },
    { transaction },
  )) as RefreshTokenInstance;

  return { token, row };
};

const revokeSessionAndTokens = async (
  session: SessionInstance,
  now: Date,
  reason: SessionRevokeReason,
  context: RequestContext,
  transaction: Transaction,
  eventType: SecurityEventType,
  detail: unknown,
): Promise<void> => {
  await session.update({ revokedAt: now, revokeReason: reason }, { transaction });
  await RefreshToken.update(
    { revokedAt: now, revokeReason: reason, graceAttemptHash: null },
    { where: { sessionId: session.id, revokedAt: null }, transaction },
  );
  await recordSecurityEvent(
    {
      userId: session.userId,
      sessionId: session.id,
      type: eventType,
      context,
      detail,
    },
    transaction,
  );
};

const recordRefreshRejected = async (
  token: RefreshTokenInstance,
  context: RequestContext,
  reason: string,
  transaction: Transaction,
): Promise<void> => {
  await recordSecurityEvent(
    {
      userId: token.userId,
      sessionId: token.sessionId,
      type: 'refresh_rejected',
      context,
      detail: { tokenId: token.id, reason },
    },
    transaction,
  );
};

const isRefreshTokenUsable = (token: RefreshTokenInstance, now: Date): boolean =>
  token.usedAt === null &&
  token.revokedAt === null &&
  token.expiresAt.getTime() > now.getTime();

/**
 * Xoay vòng refresh token an toàn cho production:
 * - Lock theo thứ tự cố định: sessions -> refresh_tokens (tránh deadlock với logout).
 * - Token chỉ dùng 1 lần; replay ngoài grace => coi là bị lộ, thu hồi cả phiên.
 * - Trong grace: chỉ phục hồi khi X-Refresh-Attempt-Id khớp (chống mất response),
 *   ngược lại trả 409 để client retry bằng cookie mới, không revoke oan.
 */
export const rotateSessionTokens = async (
  currentRefreshToken: string,
  context: RequestContext,
  attemptKey: string | null,
): Promise<IssuedTokens> => {
  const tokenHash = hashRefreshToken(currentRefreshToken);
  const attemptHash = attemptKey === null ? null : hashAttemptKey(attemptKey);
  const graceSeconds = env.auth.refreshToken.reuseGraceSeconds;

  const result = await withTransactionRetry<RotationResult>(async (transaction) => {
    const locator = (await RefreshToken.findOne({
      where: { tokenHash },
      transaction,
    })) as RefreshTokenInstance | null;

    if (locator === null) {
      return { ok: false, error: appError('REFRESH_TOKEN_INVALID') };
    }

    const session = (await Session.findByPk(locator.sessionId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as SessionInstance | null;

    if (session === null) {
      return { ok: false, error: appError('REFRESH_TOKEN_INVALID') };
    }

    const currentToken = (await RefreshToken.findByPk(locator.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as RefreshTokenInstance | null;

    if (currentToken === null) {
      return { ok: false, error: appError('REFRESH_TOKEN_INVALID') };
    }

    const now = new Date();

    if (session.revokedAt !== null) {
      return { ok: false, error: appError('SESSION_REVOKED') };
    }

    if (session.absoluteExpiresAt.getTime() <= now.getTime()) {
      await revokeSessionAndTokens(
        session,
        now,
        'expired',
        context,
        transaction,
        'session_revoked',
        { reason: 'expired' },
      );

      return { ok: false, error: appError('SESSION_EXPIRED') };
    }

    if (isRefreshTokenUsable(currentToken, now)) {
      const nextExpiresAt = refreshExpiryFor(now, session.absoluteExpiresAt);

      await currentToken.update(
        {
          usedAt: now,
          revokedAt: now,
          revokeReason: 'rotated',
          graceAttemptHash: attemptHash,
        },
        { transaction },
      );

      const { token: nextRefreshToken, row: nextToken } = await createRefreshTokenRow(
        {
          userId: currentToken.userId,
          sessionId: currentToken.sessionId,
          parentTokenId: currentToken.id,
          expiresAt: nextExpiresAt,
          context,
          graceAttemptHash: null,
        },
        transaction,
      );

      await currentToken.update({ replacedByTokenId: nextToken.id }, { transaction });
      await session.update({ lastUsedAt: now }, { transaction });
      await recordSecurityEvent(
        {
          userId: session.userId,
          sessionId: session.id,
          type: 'refresh',
          context,
          detail: { tokenId: nextToken.id },
        },
        transaction,
      );

      return {
        ok: true,
        tokens: issueTokens(
          session.userId,
          session.id,
          nextRefreshToken,
          nextExpiresAt,
          now,
        ),
      };
    }

    const decision = classifyTokenReplay(currentToken, now, graceSeconds, attemptHash);

    switch (decision.kind) {
      case 'expired': {
        await revokeSessionAndTokens(
          session,
          now,
          'expired',
          context,
          transaction,
          'session_revoked',
          { reason: 'expired', tokenId: currentToken.id },
        );

        return { ok: false, error: appError('SESSION_EXPIRED') };
      }

      case 'inconsistent': {
        await recordRefreshRejected(currentToken, context, 'inconsistent', transaction);

        return { ok: false, error: appError('AUTH_TOKEN_STATE_INCONSISTENT') };
      }

      case 'invalid': {
        return { ok: false, error: appError('REFRESH_TOKEN_INVALID') };
      }

      case 'revoked': {
        await recordRefreshRejected(
          currentToken,
          context,
          currentToken.revokeReason ?? 'revoked',
          transaction,
        );

        return { ok: false, error: appError('SESSION_REVOKED') };
      }

      case 'reuse': {
        await currentToken.update(
          { reuseDetectedAt: now, graceAttemptHash: null },
          { transaction },
        );
        await revokeSessionAndTokens(
          session,
          now,
          'reuse_detected',
          context,
          transaction,
          'reuse_detected',
          { tokenId: currentToken.id },
        );
        await Notification.create(
          {
            userId: session.userId,
            title: 'Phiên đăng nhập đã kết thúc',
            message:
              'Hệ thống vừa đăng xuất khỏi thiết bị này để bảo vệ tài khoản khi phiên đăng nhập được sử dụng lại. Nếu không phải bạn, hãy đổi mật khẩu; nếu đúng là bạn, vui lòng đăng nhập lại.',
            type: 'system',
            relatedType: 'session',
            relatedId: session.id,
            channels: ['in_app'],
            isRead: false,
            readAt: null,
          },
          { transaction },
        );

        return { ok: false, error: appError('REFRESH_TOKEN_REUSED') };
      }

      case 'grace_retry': {
        await recordRefreshRejected(currentToken, context, 'in_grace', transaction);

        return {
          ok: false,
          error: appError('REFRESH_IN_GRACE', { retryAfterSeconds: 1 }),
        };
      }

      case 'grace_recover': {
        const child =
          currentToken.replacedByTokenId === null
            ? null
            : ((await RefreshToken.findByPk(currentToken.replacedByTokenId, {
                transaction,
                lock: transaction.LOCK.UPDATE,
              })) as RefreshTokenInstance | null);

        if (child === null || !isRefreshTokenUsable(child, now)) {
          await recordRefreshRejected(currentToken, context, 'in_grace_stale', transaction);

          return {
            ok: false,
            error: appError('REFRESH_IN_GRACE', { retryAfterSeconds: 1 }),
          };
        }

        const nextExpiresAt = refreshExpiryFor(now, session.absoluteExpiresAt);

        await child.update(
          { usedAt: now, revokedAt: now, revokeReason: 'rotated' },
          { transaction },
        );

        const { token: nextRefreshToken, row: nextToken } = await createRefreshTokenRow(
          {
            userId: currentToken.userId,
            sessionId: currentToken.sessionId,
            parentTokenId: currentToken.id,
            expiresAt: nextExpiresAt,
            context,
            graceAttemptHash: null,
          },
          transaction,
        );

        await currentToken.update({ replacedByTokenId: nextToken.id }, { transaction });
        await session.update({ lastUsedAt: now }, { transaction });
        await recordSecurityEvent(
          {
            userId: session.userId,
            sessionId: session.id,
            type: 'refresh',
            context,
            detail: { tokenId: nextToken.id, graceRecovered: true },
          },
          transaction,
        );

        return {
          ok: true,
          tokens: issueTokens(
            session.userId,
            session.id,
            nextRefreshToken,
            nextExpiresAt,
            now,
          ),
        };
      }

      default: {
        return { ok: false, error: appError('AUTH_TOKEN_STATE_INCONSISTENT') };
      }
    }
  });

  if (!result.ok) {
    throw result.error;
  }

  return result.tokens;
};

export const revokeSession = async (
  userId: number,
  sessionId: number,
  context: RequestContext,
): Promise<void> => {
  const now = new Date();
  const transaction = await sequelize.transaction();
  let committed = false;

  try {
    const session = (await Session.findOne({
      where: { id: sessionId, userId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as SessionInstance | null;

    if (session === null) {
      await transaction.commit();
      committed = true;
      return;
    }

    const alreadyRevoked = session.revokedAt !== null;

    if (!alreadyRevoked) {
      await session.update({ revokedAt: now, revokeReason: 'logout' }, { transaction });
      await RefreshToken.update(
        { revokedAt: now, revokeReason: 'logout', graceAttemptHash: null },
        { where: { sessionId, revokedAt: null }, transaction },
      );
    }

    await recordSecurityEvent(
      {
        userId,
        sessionId,
        type: 'logout',
        context,
        detail: { alreadyRevoked },
      },
      transaction,
    );

    await transaction.commit();
    committed = true;
  } catch (error) {
    if (!committed) {
      await transaction.rollback();
    }

    throw error;
  }
};

export const listActiveSessions = async (
  userId: number,
  currentSessionId: number,
): Promise<SessionSummary[]> => {
  const now = new Date();
  const sessions = (await Session.findAll({
    where: {
      userId,
      revokedAt: null,
      absoluteExpiresAt: { [Op.gt]: now },
    },
    order: [
      ['lastUsedAt', 'DESC'],
      ['createdAt', 'DESC'],
    ],
  })) as SessionInstance[];

  return sessions.map((session) => ({
    id: session.id,
    userAgent: session.userAgent,
    ipAddress: session.ipAddress,
    absoluteExpiresAt: session.absoluteExpiresAt,
    lastUsedAt: session.lastUsedAt,
    createdAt: session.createdAt,
    isCurrent: session.id === currentSessionId,
  }));
};

export const revokeOwnSession = async (
  userId: number,
  sessionId: number,
  currentSessionId: number,
  context: RequestContext,
): Promise<RevokeOwnSessionResult> => {
  const now = new Date();
  const transaction = await sequelize.transaction();
  let committed = false;

  try {
    const session = (await Session.findOne({
      where: { id: sessionId, userId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as SessionInstance | null;

    if (session === null) {
      await transaction.commit();
      committed = true;
      throw appError('SESSION_NOT_FOUND');
    }

    const wasCurrent = session.id === currentSessionId;

    if (session.revokedAt !== null) {
      await transaction.commit();
      committed = true;
      return { sessionId, revoked: false, alreadyRevoked: true, wasCurrent };
    }

    await session.update({ revokedAt: now, revokeReason: 'logout' }, { transaction });
    await RefreshToken.update(
      { revokedAt: now, revokeReason: 'logout', graceAttemptHash: null },
      { where: { sessionId, revokedAt: null }, transaction },
    );
    await recordSecurityEvent(
      {
        userId,
        sessionId,
        type: 'session_revoked',
        context,
        detail: { sessionId, source: 'self_service' },
      },
      transaction,
    );

    await transaction.commit();
    committed = true;

    return { sessionId, revoked: true, alreadyRevoked: false, wasCurrent };
  } catch (error) {
    if (!committed) {
      await transaction.rollback();
    }

    throw error;
  }
};

export const revokeUserSessions = async (
  userId: number,
  context: RequestContext,
  options: RevokeUserSessionsOptions,
): Promise<number> => {
  const now = new Date();
  const ownsTransaction = options.transaction === undefined;
  const transaction = options.transaction ?? (await sequelize.transaction());
  let committed = false;

  try {
    const openSessions = (await Session.findAll({
      where: {
        userId,
        revokedAt: null,
        ...(options.excludeSessionId === undefined
          ? {}
          : { id: { [Op.ne]: options.excludeSessionId } }),
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
      order: [['id', 'ASC']],
    })) as SessionInstance[];

    if (openSessions.length > 0) {
      await Session.update(
        { revokedAt: now, revokeReason: options.reason },
        {
          where: {
            userId,
            revokedAt: null,
            ...(options.excludeSessionId === undefined
              ? {}
              : { id: { [Op.ne]: options.excludeSessionId } }),
          },
          transaction,
        },
      );
    }

    if (options.excludeSessionId === undefined) {
      await RefreshToken.update(
        { revokedAt: now, revokeReason: options.reason, graceAttemptHash: null },
        { where: { userId, revokedAt: null }, transaction },
      );
    } else if (openSessions.length > 0) {
      await RefreshToken.update(
        { revokedAt: now, revokeReason: options.reason, graceAttemptHash: null },
        {
          where: {
            sessionId: { [Op.in]: openSessions.map((session) => session.id) },
            revokedAt: null,
          },
          transaction,
        },
      );
    }

    await recordSecurityEvent(
      {
        userId,
        sessionId: null,
        type: options.eventType ?? 'session_revoked',
        context,
        detail: {
          reason: options.reason,
          scope: options.excludeSessionId === undefined ? 'all' : 'others',
          revokedSessions: openSessions.length,
        },
      },
      transaction,
    );

    if (ownsTransaction) {
      await transaction.commit();
      committed = true;
    }

    return openSessions.length;
  } catch (error) {
    if (ownsTransaction && !committed) {
      await transaction.rollback();
    }

    throw error;
  }
};

export const revokeAllSessions = (
  userId: number,
  context: RequestContext,
): Promise<number> =>
  revokeUserSessions(userId, context, {
    reason: 'logout_all',
    eventType: 'logout_all',
  });
