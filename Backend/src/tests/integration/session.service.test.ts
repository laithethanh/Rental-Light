import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { env } from '../../config/env';
import { sequelize } from '../../config/database';
import {
  Notification,
  RefreshToken,
  SecurityEvent,
  Session,
  type NotificationAttributes,
  type RefreshTokenAttributes,
  type SecurityEventAttributes,
  type SessionAttributes,
} from '../../models';
import {
  createSessionWithTokens,
  listActiveSessions,
  revokeAllSessions,
  revokeOwnSession,
  revokeSession,
  revokeUserSessions,
  rotateSessionTokens,
  type RequestContext,
} from '../../services/session.service';
import { verifyAccessToken } from '../../services/token.service';
import { hashRefreshToken } from '../../utils/token';
import { resetDatabase } from '../helpers/database';
import { createUser, updateRow } from '../helpers/factories';

type SessionRow = SessionAttributes;
type TokenRow = RefreshTokenAttributes;
type EventRow = SecurityEventAttributes;
type NotificationRow = NotificationAttributes;

const raw = <T>(query: Promise<unknown>): Promise<T> => query as unknown as Promise<T>;

const context: RequestContext = {
  userAgent: 'vitest-agent/1.0',
  ipAddress: '10.0.0.5',
};

const attemptKey = 'attempt-key-abcdefgh';
const otherAttemptKey = 'another-key-abcdefgh';

const refreshRows = (): Promise<TokenRow[]> =>
  raw<TokenRow[]>(RefreshToken.findAll({ order: [['id', 'ASC']], raw: true }));

const findSession = (id: number): Promise<SessionRow | null> =>
  raw<SessionRow | null>(Session.findByPk(id, { raw: true }));

const findToken = (id: number): Promise<TokenRow | null> =>
  raw<TokenRow | null>(RefreshToken.findByPk(id, { raw: true }));

const findFirstToken = (): Promise<TokenRow | null> =>
  raw<TokenRow | null>(RefreshToken.findOne({ raw: true }));

const securityEvents = (): Promise<EventRow[]> =>
  raw<EventRow[]>(SecurityEvent.findAll({ order: [['id', 'ASC']], raw: true }));

const rotate = (token: string, key: string | null = null) =>
  rotateSessionTokens(token, context, key);

const reuse = async (token: string, key: string | null = null) => {
  try {
    await rotate(token, key);
  } catch (error) {
    return error as { code?: string; retryAfterSeconds?: number };
  }

  throw new Error('expected rotation to fail');
};

const makePast = (seconds: number): Date => new Date(Date.now() - seconds * 1000);
const makeFuture = (seconds: number): Date => new Date(Date.now() + seconds * 1000);

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('createSessionWithTokens', () => {
  it('persists a session and its first refresh token', async () => {
    const user = await createUser(sequelize);

    const tokens = await createSessionWithTokens(user, context);
    const payload = verifyAccessToken(tokens.accessToken);
    const session = await findSession(tokens.sessionId);
    const rows = await refreshRows();

    expect(tokens.sessionId).toBeGreaterThan(0);
    expect(tokens.accessTokenExpiresIn).toBe(
      env.auth.accessToken.ttlMinutes * 60,
    );
    expect(tokens.refreshTokenExpiresIn).toBeGreaterThan(0);
    expect(payload).toMatchObject({ userId: user, sessionId: tokens.sessionId });

    expect(session).not.toBeNull();
    expect(session?.userId).toBe(user);
    expect(session?.revokedAt).toBeNull();
    expect(session?.revokeReason).toBeNull();
    expect(session?.lastUsedAt).toBeInstanceOf(Date);
    expect(session?.absoluteExpiresAt.getTime()).toBeGreaterThan(Date.now());

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId: user,
      sessionId: tokens.sessionId,
      parentTokenId: null,
      replacedByTokenId: null,
      tokenHash: hashRefreshToken(tokens.refreshToken),
    });
    expect(rows[0]?.tokenHash).not.toBe(tokens.refreshToken);
    expect(rows[0]?.expiresAt.getTime()).toBeLessThanOrEqual(
      (session?.absoluteExpiresAt.getTime() ?? 0) + 1000,
    );
  });

  it('records the client context on the session and refresh token', async () => {
    const user = await createUser(sequelize);

    await createSessionWithTokens(user, context);
    const session = await raw<SessionRow | null>(Session.findOne({ raw: true }));
    const token = await findFirstToken();

    expect(session).toMatchObject({
      userAgent: context.userAgent,
      ipAddress: context.ipAddress,
    });
    expect(token).toMatchObject({
      userAgent: context.userAgent,
      ipAddress: context.ipAddress,
    });
  });

  it('joins an externally supplied transaction', async () => {
    const user = await createUser(sequelize);

    const transaction = await sequelize.transaction();
    await createSessionWithTokens(user, context, transaction);
    await transaction.rollback();

    expect(await Session.count()).toBe(0);
    expect(await RefreshToken.count()).toBe(0);
  });

  it('commits when the surrounding transaction commits', async () => {
    const user = await createUser(sequelize);

    const transaction = await sequelize.transaction();
    const tokens = await createSessionWithTokens(user, context, transaction);
    await transaction.commit();

    expect(await Session.count()).toBe(1);
    expect(await RefreshToken.count()).toBe(1);
    expect(verifyAccessToken(tokens.accessToken).sessionId).toBe(tokens.sessionId);
  });
});

describe('rotateSessionTokens', () => {
  it('rotates a usable token and chains the new token to the old one', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);
    const before = await findSession(issued.sessionId);

    const rotated = await rotate(issued.refreshToken);

    expect(rotated.refreshToken).not.toBe(issued.refreshToken);
    expect(rotated.sessionId).toBe(issued.sessionId);
    expect(verifyAccessToken(rotated.accessToken)).toMatchObject({
      userId: user,
      sessionId: issued.sessionId,
    });

    const rows = await refreshRows();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ revokeReason: 'rotated' });
    expect(rows[0]?.usedAt).toBeInstanceOf(Date);
    expect(rows[0]?.revokedAt).toBeInstanceOf(Date);
    expect(rows[0]?.replacedByTokenId).toBe(rows[1]?.id);
    expect(rows[1]).toMatchObject({
      parentTokenId: rows[0]?.id,
      tokenHash: hashRefreshToken(rotated.refreshToken),
      revokedAt: null,
      usedAt: null,
    });

    const after = await findSession(issued.sessionId);
    expect(after?.revokedAt).toBeNull();
    expect(after?.lastUsedAt?.getTime() ?? 0).toBeGreaterThanOrEqual(
      before?.lastUsedAt?.getTime() ?? 0,
    );

    const events = await securityEvents();
    expect(events.map((event) => event.type)).toContain('refresh');
  });

  it('supports chained rotations', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);

    const second = await rotate(issued.refreshToken);
    const third = await rotate(second.refreshToken);

    const rows = await refreshRows();
    expect(rows).toHaveLength(3);
    expect(rows[1]?.replacedByTokenId).toBe(rows[2]?.id);
    expect(rows[2]?.parentTokenId).toBe(rows[1]?.id);
    expect(rows[2]?.tokenHash).toBe(hashRefreshToken(third.refreshToken));
  });

  it('clamps the rotated token to the session absolute expiry', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);
    const absolute = makeFuture(2 * 24 * 60 * 60);

    await updateRow(sequelize, 'sessions', issued.sessionId, {
      absoluteExpiresAt: absolute,
    });
    const rotated = await rotate(issued.refreshToken);
    const rows = await refreshRows();
    const next = rows[1];

    expect(Math.abs((next?.expiresAt.getTime() ?? 0) - absolute.getTime())).toBeLessThan(
      5_000,
    );
    expect(rotated.refreshTokenExpiresIn).toBeLessThanOrEqual(
      env.auth.refreshToken.ttlDays * 24 * 60 * 60,
    );
  });

  it('rejects an unknown refresh token without logging an event', async () => {
    await expect(rotate('not-a-real-token')).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_INVALID',
    });

    expect(await SecurityEvent.count()).toBe(0);
  });

  it('rejects a token revoked by logout and records the attempt', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);
    const token = await findFirstToken();

    await updateRow(sequelize, 'refresh_tokens', token?.id ?? 0, {
      revokedAt: new Date(),
      revokeReason: 'logout',
    });

    await expect(rotate(issued.refreshToken)).rejects.toMatchObject({
      code: 'SESSION_REVOKED',
    });

    const events = await securityEvents();
    const rejected = events.find((event) => event.type === 'refresh_rejected');
    expect(rejected?.detail).toMatchObject({ reason: 'logout' });
  });

  it('rejects any token from a revoked session', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);

    await updateRow(sequelize, 'sessions', issued.sessionId, {
      revokedAt: new Date(),
      revokeReason: 'admin',
    });

    await expect(rotate(issued.refreshToken)).rejects.toMatchObject({
      code: 'SESSION_REVOKED',
    });
    expect((await findSession(issued.sessionId))?.revokeReason).toBe('admin');
  });

  it('revokes the session when the refresh token itself expired', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);
    const token = await findFirstToken();

    await updateRow(sequelize, 'refresh_tokens', token?.id ?? 0, {
      expiresAt: makePast(60),
    });

    await expect(rotate(issued.refreshToken)).rejects.toMatchObject({
      code: 'SESSION_EXPIRED',
    });

    const session = await findSession(issued.sessionId);
    expect(session?.revokedAt).toBeInstanceOf(Date);
    expect(session?.revokeReason).toBe('expired');
    expect(await RefreshToken.count({ where: { revokedAt: null } })).toBe(0);

    const events = await securityEvents();
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'session_revoked',
        detail: expect.objectContaining({ reason: 'expired' }),
      }),
    );
  });

  it('revokes the session when its absolute lifetime elapsed', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);

    await updateRow(sequelize, 'sessions', issued.sessionId, {
      absoluteExpiresAt: makePast(60),
    });

    await expect(rotate(issued.refreshToken)).rejects.toMatchObject({
      code: 'SESSION_EXPIRED',
    });

    expect((await findSession(issued.sessionId))?.revokeReason).toBe('expired');
  });

  it('treats a replay after the grace window as a compromise', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);
    const rotated = await rotate(issued.refreshToken);
    const oldToken = await raw<TokenRow | null>(
      RefreshToken.findOne({
        where: { tokenHash: hashRefreshToken(issued.refreshToken) },
        raw: true,
      }),
    );

    await updateRow(sequelize, 'refresh_tokens', oldToken?.id ?? 0, {
      revokedAt: makePast(env.auth.refreshToken.reuseGraceSeconds + 120),
    });

    await expect(rotate(issued.refreshToken)).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_REUSED',
    });

    const session = await findSession(issued.sessionId);
    expect(session?.revokeReason).toBe('reuse_detected');
    expect(await RefreshToken.count({ where: { revokedAt: null } })).toBe(0);

    const currentOld = await findToken(oldToken?.id ?? 0);
    expect(currentOld?.reuseDetectedAt).toBeInstanceOf(Date);

    const notification = await raw<NotificationRow | null>(
      Notification.findOne({ raw: true }),
    );
    expect(notification).toMatchObject({
      userId: user,
      type: 'system',
      relatedType: 'session',
      relatedId: issued.sessionId,
    });

    const events = await securityEvents();
    expect(events.map((event) => event.type)).toContain('reuse_detected');

    await expect(rotate(rotated.refreshToken)).rejects.toMatchObject({
      code: 'SESSION_REVOKED',
    });
  });

  it('asks the client to retry inside the grace window without revoking', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);
    await rotate(issued.refreshToken, attemptKey);

    const error = await reuse(issued.refreshToken);

    expect(error.code).toBe('REFRESH_IN_GRACE');
    expect(error.retryAfterSeconds).toBe(1);
    expect((await findSession(issued.sessionId))?.revokedAt).toBeNull();

    const events = await securityEvents();
    const rejected = events.find((event) => event.type === 'refresh_rejected');
    expect(rejected?.detail).toMatchObject({ reason: 'in_grace' });
  });

  it('rejects a grace retry with a different attempt id', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);
    await rotate(issued.refreshToken, attemptKey);

    const error = await reuse(issued.refreshToken, otherAttemptKey);

    expect(error.code).toBe('REFRESH_IN_GRACE');
    expect((await findSession(issued.sessionId))?.revokedAt).toBeNull();
  });

  it('recovers the same attempt id inside the grace window', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);
    const first = await rotate(issued.refreshToken, attemptKey);

    const recovered = await rotate(issued.refreshToken, attemptKey);

    expect(recovered.refreshToken).not.toBe(first.refreshToken);
    expect(recovered.sessionId).toBe(issued.sessionId);

    const session = await findSession(issued.sessionId);
    expect(session?.revokedAt).toBeNull();

    const rows = await refreshRows();
    expect(rows).toHaveLength(3);
    expect(rows[0]?.revokedAt).toBeInstanceOf(Date);
    expect(rows[1]?.revokeReason).toBe('rotated');
    expect(rows[1]?.revokedAt).toBeInstanceOf(Date);
    expect(rows[2]?.tokenHash).toBe(hashRefreshToken(recovered.refreshToken));

    const events = await securityEvents();
    const refreshEvent = events.filter((event) => event.type === 'refresh').at(-1);
    expect(refreshEvent?.detail).toMatchObject({ graceRecovered: true });
  });

  it('does not recover when the replacement token is already spent', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);
    await rotate(issued.refreshToken, attemptKey);

    const rows = await refreshRows();
    const child = rows[1];

    await updateRow(sequelize, 'refresh_tokens', child?.id ?? 0, {
      usedAt: new Date(),
      revokedAt: new Date(),
      revokeReason: 'rotated',
    });

    const error = await reuse(issued.refreshToken, attemptKey);

    expect(error.code).toBe('REFRESH_IN_GRACE');
    expect((await findSession(issued.sessionId))?.revokedAt).toBeNull();

    const events = await securityEvents();
    const rejected = events.filter((event) => event.type === 'refresh_rejected').at(-1);
    expect(rejected?.detail).toMatchObject({ reason: 'in_grace_stale' });
  });
});

describe('revokeSession', () => {
  it('revokes the session and every open token', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);
    await rotate(issued.refreshToken);

    await revokeSession(user, issued.sessionId, context);

    const session = await findSession(issued.sessionId);
    expect(session?.revokeReason).toBe('logout');
    expect(session?.revokedAt).toBeInstanceOf(Date);
    expect(await RefreshToken.count({ where: { revokedAt: null } })).toBe(0);
    expect(await RefreshToken.count({ where: { revokeReason: 'logout' } })).toBe(1);

    const events = await securityEvents();
    const logout = events.find((event) => event.type === 'logout');
    expect(logout?.detail).toMatchObject({ alreadyRevoked: false });
  });

  it('is idempotent and records alreadyRevoked on repeat', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);

    await revokeSession(user, issued.sessionId, context);
    await revokeSession(user, issued.sessionId, context);

    const events = await securityEvents();
    expect(
      events.filter((event) => event.type === 'logout').map((event) => event.detail),
    ).toEqual([
      expect.objectContaining({ alreadyRevoked: false }),
      expect.objectContaining({ alreadyRevoked: true }),
    ]);
  });

  it('does not revoke a session owned by another user', async () => {
    const owner = await createUser(sequelize);
    const attacker = await createUser(sequelize);
    const issued = await createSessionWithTokens(owner, context);

    await revokeSession(attacker, issued.sessionId, context);

    expect((await findSession(issued.sessionId))?.revokedAt).toBeNull();
    expect(await RefreshToken.count({ where: { revokedAt: null } })).toBe(1);
  });
});

describe('revokeUserSessions', () => {
  it('revokes every open session of a user and reports the count', async () => {
    const user = await createUser(sequelize);
    const first = await createSessionWithTokens(user, context);
    const second = await createSessionWithTokens(user, context);

    const revoked = await revokeAllSessions(user, context);

    expect(revoked).toBe(2);
    expect(await Session.count({ where: { userId: user, revokedAt: null } })).toBe(0);
    expect(await RefreshToken.count({ where: { revokedAt: null } })).toBe(0);
    expect((await findSession(first.sessionId))?.revokeReason).toBe('logout_all');
    expect((await findSession(second.sessionId))?.revokeReason).toBe('logout_all');

    const events = await securityEvents();
    const event = events.find((row) => row.type === 'logout_all');
    expect(event?.detail).toMatchObject({ scope: 'all', revokedSessions: 2 });
  });

  it('keeps the excluded session and its tokens alive', async () => {
    const user = await createUser(sequelize);
    const kept = await createSessionWithTokens(user, context);
    await createSessionWithTokens(user, context);

    const revoked = await revokeUserSessions(user, context, {
      reason: 'logout',
      excludeSessionId: kept.sessionId,
    });

    expect(revoked).toBe(1);
    expect((await findSession(kept.sessionId))?.revokedAt).toBeNull();
    expect(
      await RefreshToken.count({
        where: { sessionId: kept.sessionId, revokedAt: null },
      }),
    ).toBe(1);

    const events = await securityEvents();
    expect(events[0]?.detail).toMatchObject({ scope: 'others', revokedSessions: 1 });
  });

  it('leaves sessions of other users untouched', async () => {
    const user = await createUser(sequelize);
    const other = await createUser(sequelize);
    const mine = await createSessionWithTokens(user, context);
    const theirs = await createSessionWithTokens(other, context);

    await revokeAllSessions(user, context);

    expect((await findSession(mine.sessionId))?.revokedAt).toBeInstanceOf(Date);
    expect((await findSession(theirs.sessionId))?.revokedAt).toBeNull();
  });
});

describe('listActiveSessions', () => {
  it('returns only open, unexpired sessions ordered by recent use', async () => {
    const user = await createUser(sequelize);
    const older = await createSessionWithTokens(user, context);
    const newer = await createSessionWithTokens(user, context);
    const revoked = await createSessionWithTokens(user, context);
    const expired = await createSessionWithTokens(user, context);

    await updateRow(sequelize, 'sessions', older.sessionId, {
      lastUsedAt: makePast(600),
    });
    await updateRow(sequelize, 'sessions', revoked.sessionId, {
      revokedAt: new Date(),
      revokeReason: 'logout',
    });
    await updateRow(sequelize, 'sessions', expired.sessionId, {
      absoluteExpiresAt: makePast(60),
    });

    const sessions = await listActiveSessions(user, newer.sessionId);

    expect(sessions.map((session) => session.id)).toEqual([
      newer.sessionId,
      older.sessionId,
    ]);
    expect(sessions[0]).toMatchObject({
      isCurrent: true,
      userAgent: context.userAgent,
      ipAddress: context.ipAddress,
    });
    expect(sessions[1]?.isCurrent).toBe(false);
  });
});

describe('revokeOwnSession', () => {
  it('revokes another session of the same user', async () => {
    const user = await createUser(sequelize);
    const current = await createSessionWithTokens(user, context);
    const other = await createSessionWithTokens(user, context);

    const result = await revokeOwnSession(
      user,
      other.sessionId,
      current.sessionId,
      context,
    );

    expect(result).toEqual({
      sessionId: other.sessionId,
      revoked: true,
      alreadyRevoked: false,
      wasCurrent: false,
    });
    expect((await findSession(other.sessionId))?.revokeReason).toBe('logout');
    expect((await findSession(current.sessionId))?.revokedAt).toBeNull();
  });

  it('flags the current session and is idempotent', async () => {
    const user = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);

    const first = await revokeOwnSession(
      user,
      issued.sessionId,
      issued.sessionId,
      context,
    );
    const second = await revokeOwnSession(
      user,
      issued.sessionId,
      issued.sessionId,
      context,
    );

    expect(first).toMatchObject({ revoked: true, wasCurrent: true });
    expect(second).toMatchObject({
      revoked: false,
      alreadyRevoked: true,
      wasCurrent: true,
    });
  });

  it('reports SESSION_NOT_FOUND for unknown or foreign sessions', async () => {
    const owner = await createUser(sequelize);
    const intruder = await createUser(sequelize);
    const issued = await createSessionWithTokens(owner, context);

    await expect(
      revokeOwnSession(intruder, issued.sessionId, 999_999, context),
    ).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });

    await expect(
      revokeOwnSession(owner, 999_999, issued.sessionId, context),
    ).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });

    expect((await findSession(issued.sessionId))?.revokedAt).toBeNull();
  });
});
