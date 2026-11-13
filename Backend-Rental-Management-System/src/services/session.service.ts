import { Op, type Transaction } from 'sequelize';
import { env } from '../config/env';
import {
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
import { generateRefreshToken, hashRefreshToken } from '../utils/token';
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
): Promise<IssuedTokens> => {
  const now = new Date();
  const absoluteExpiresAt = addDays(now, env.auth.session.absoluteTtlDays);
  const refreshExpiresAt = refreshExpiryFor(now, absoluteExpiresAt);
  const refreshToken = generateRefreshToken();
  const transaction = await sequelize.transaction();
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
      },
      { transaction },
    );

    await transaction.commit();
    committed = true;

    return issueTokens(userId, session.id, refreshToken, refreshExpiresAt, now);
  } catch (error) {
    if (!committed) {
      await transaction.rollback();
    }

    throw error;
  }
};

/**
 * Xoay vòng refresh token theo đúng runbook:
 * - UPDATE nguyên tử để đảm bảo mỗi token chỉ được dùng 1 lần.
 * - Nếu token đã được xoay vòng và bị gửi lại => coi là bị lộ, thu hồi toàn bộ session.
 * - Có grace window ngắn cho nhiều tab/request đồng thời trên cùng thiết bị.
 */
export const rotateSessionTokens = async (
  currentRefreshToken: string,
  context: RequestContext,
): Promise<IssuedTokens> => {
  const tokenHash = hashRefreshToken(currentRefreshToken);
  const now = new Date();
  const transaction = await sequelize.transaction();
  let committed = false;

  try {
    const [rotatedCount] = await RefreshToken.update(
      { usedAt: now, revokedAt: now, revokeReason: 'rotated' },
      {
        where: {
          tokenHash,
          usedAt: null,
          revokedAt: null,
          expiresAt: { [Op.gt]: now },
        },
        transaction,
      },
    );

    if (rotatedCount === 0) {
      const rejection = await resolveUnrotatableToken(tokenHash, context, now, transaction);
      committed = true;
      throw rejection;
    }

    const currentToken = (await RefreshToken.findOne({
      where: { tokenHash },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as RefreshTokenInstance | null;

    if (currentToken === null) {
      throw appError('REFRESH_TOKEN_INVALID');
    }

    const session = (await Session.findByPk(currentToken.sessionId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as SessionInstance | null;

    if (session === null) {
      throw appError('REFRESH_TOKEN_INVALID');
    }

    if (session.revokedAt !== null) {
      throw appError('SESSION_REVOKED');
    }

    if (session.absoluteExpiresAt.getTime() <= now.getTime()) {
      await session.update({ revokedAt: now, revokeReason: 'expired' }, { transaction });
      await RefreshToken.update(
        { revokedAt: now, revokeReason: 'expired' },
        { where: { sessionId: session.id, revokedAt: null }, transaction },
      );
      await recordSecurityEvent(
        {
          userId: session.userId,
          sessionId: session.id,
          type: 'session_revoked',
          context,
          detail: { reason: 'expired' },
        },
        transaction,
      );

      await transaction.commit();
      committed = true;

      throw appError('SESSION_EXPIRED');
    }

    const nextRefreshToken = generateRefreshToken();
    const nextExpiresAt = refreshExpiryFor(now, session.absoluteExpiresAt);

    const nextToken = (await RefreshToken.create(
      {
        userId: currentToken.userId,
        sessionId: currentToken.sessionId,
        tokenHash: hashRefreshToken(nextRefreshToken),
        parentTokenId: currentToken.id,
        replacedByTokenId: null,
        userAgent: context.userAgent,
        ipAddress: context.ipAddress,
        expiresAt: nextExpiresAt,
        usedAt: null,
        revokedAt: null,
        revokeReason: null,
        reuseDetectedAt: null,
      },
      { transaction },
    )) as RefreshTokenInstance;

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

    await transaction.commit();
    committed = true;

    return issueTokens(session.userId, session.id, nextRefreshToken, nextExpiresAt, now);
  } catch (error) {
    if (!committed) {
      await transaction.rollback();
    }

    throw error;
  }
};

const resolveUnrotatableToken = async (
  tokenHash: string,
  context: RequestContext,
  now: Date,
  transaction: Transaction,
): Promise<AppError> => {
  const existing = (await RefreshToken.findOne({
    where: { tokenHash },
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as RefreshTokenInstance | null;

  if (existing === null) {
    await transaction.commit();
    return appError('REFRESH_TOKEN_INVALID');
  }

  if (existing.revokedAt === null) {
    await existing.update(
      { revokedAt: now, revokeReason: 'expired' },
      { transaction },
    );
    await recordSecurityEvent(
      {
        userId: existing.userId,
        sessionId: existing.sessionId,
        type: 'refresh_rejected',
        context,
        detail: { tokenId: existing.id, reason: 'expired' },
      },
      transaction,
    );
    await transaction.commit();

    return appError('REFRESH_TOKEN_INVALID');
  }

  const isRecentlyRotated =
    existing.revokeReason === 'rotated' &&
    now.getTime() - existing.revokedAt.getTime() <=
      env.auth.refreshToken.reuseGraceSeconds * 1000;
  const isSameClient =
    (existing.ipAddress ?? '') === (context.ipAddress ?? '') &&
    (existing.userAgent ?? '') === (context.userAgent ?? '');

  if (isRecentlyRotated && isSameClient) {
    await recordSecurityEvent(
      {
        userId: existing.userId,
        sessionId: existing.sessionId,
        type: 'refresh_rejected',
        context,
        detail: { tokenId: existing.id, reason: 'rotated_grace' },
      },
      transaction,
    );
    await transaction.commit();

    return appError('REFRESH_TOKEN_INVALID');
  }

  if (existing.revokeReason !== 'rotated') {
    await recordSecurityEvent(
      {
        userId: existing.userId,
        sessionId: existing.sessionId,
        type: 'refresh_rejected',
        context,
        detail: { tokenId: existing.id, reason: existing.revokeReason },
      },
      transaction,
    );
    await transaction.commit();

    return appError('SESSION_REVOKED');
  }

  await existing.update({ reuseDetectedAt: now }, { transaction });
  await Session.update(
    { revokedAt: now, revokeReason: 'reuse_detected' },
    { where: { id: existing.sessionId, revokedAt: null }, transaction },
  );
  await RefreshToken.update(
    { revokedAt: now, revokeReason: 'reuse_detected' },
    { where: { sessionId: existing.sessionId, revokedAt: null }, transaction },
  );
  await recordSecurityEvent(
    {
      userId: existing.userId,
      sessionId: existing.sessionId,
      type: 'reuse_detected',
      context,
      detail: { tokenId: existing.id },
    },
    transaction,
  );

  await transaction.commit();

  return appError('REFRESH_TOKEN_REUSED');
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
        { revokedAt: now, revokeReason: 'logout' },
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
      { revokedAt: now, revokeReason: 'logout' },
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
        { revokedAt: now, revokeReason: options.reason },
        { where: { userId, revokedAt: null }, transaction },
      );
    } else if (openSessions.length > 0) {
      await RefreshToken.update(
        { revokedAt: now, revokeReason: options.reason },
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
