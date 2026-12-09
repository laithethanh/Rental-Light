import { createHmac, randomUUID } from 'node:crypto';
import { env } from '../config/env';
import { redis, redisKey } from '../config/redis';
import type { OtpPurpose } from '../models/auth.models';

export interface OtpChallenge {
  id: string;
  userId: number | null;
  target: string;
  channel: 'sms' | 'email';
  purpose: OtpPurpose;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  createdAt: Date;
  consumedAt: Date | null;
  reservedBy?: string;
  reservedUntil?: number;
}

export interface OtpChallengeScope {
  userId: number | null;
  target: string;
  channel: 'sms' | 'email';
  purpose: OtpPurpose;
}

export type OtpAdmissionResult =
  | { accepted: true; cooldownUntilMs: number }
  | { accepted: false; reason: 'cooldown' | 'daily_limit'; retryAfterSeconds: number };

const OTP_DAILY_WINDOW_MS = 24 * 60 * 60 * 1000;
const OTP_EXPIRY_RETENTION_MS = 60 * 1000;
const OTP_INDEX_TTL_SECONDS = 24 * 60 * 60 + 60;

const targetDigest = (target: string): string =>
  createHmac('sha256', env.auth.otp.hashPepper).update(target.trim().toLowerCase()).digest('hex');

const ownerKey = (userId: number | null): string => (userId === null ? 'guest' : String(userId));

const keysFor = (scope: OtpChallengeScope) => {
  const digest = targetDigest(scope.target);
  const scopeKey = `${scope.purpose}:${ownerKey(scope.userId)}:${digest}`;
  return {
    challenge: redisKey(`otp:challenge:${scope.purpose}:${scope.channel}:${ownerKey(scope.userId)}:${digest}`),
    cooldown: redisKey(`otp:cooldown:${scopeKey}`),
    daily: redisKey(`otp:daily:${scope.purpose}:${digest}`),
    userIndex:
      scope.userId === null ? null : redisKey(`otp:index:user:${scope.userId}`),
    targetIndex: redisKey(`otp:index:target:${digest}`),
  };
};

const SEND_CHALLENGE_SCRIPT = `
local nowMs = tonumber(ARGV[1])
local cooldownMs = tonumber(ARGV[2])
local dailyWindowMs = tonumber(ARGV[3])
local maxSends = tonumber(ARGV[4])
local challengeJson = ARGV[5]
local challengeTtlMs = tonumber(ARGV[6])
local challengeId = ARGV[7]
local challengeKey = ARGV[8]
local indexTtlSeconds = tonumber(ARGV[9])
local previousChannelChallengeKey = KEYS[6]

local cooldownUntil = tonumber(redis.call('GET', KEYS[2]) or '0')
if cooldownUntil > nowMs then
  return {0, 1, math.max(1, math.ceil((cooldownUntil - nowMs) / 1000))}
end

redis.call('ZREMRANGEBYSCORE', KEYS[3], '-inf', nowMs - dailyWindowMs)
local sentCount = redis.call('ZCARD', KEYS[3])
if sentCount >= maxSends then
  local oldest = redis.call('ZRANGE', KEYS[3], 0, 0, 'WITHSCORES')
  local retryAfter = dailyWindowMs
  if oldest[2] then
    retryAfter = math.max(1, math.ceil((tonumber(oldest[2]) + dailyWindowMs - nowMs) / 1000))
  end
  return {0, 2, retryAfter}
end

redis.call('ZADD', KEYS[3], nowMs, challengeId)
redis.call('PEXPIRE', KEYS[3], dailyWindowMs)
redis.call('SET', KEYS[2], nowMs + cooldownMs, 'PX', cooldownMs)
redis.call('DEL', previousChannelChallengeKey)
redis.call('SREM', KEYS[4], previousChannelChallengeKey)
if KEYS[5] ~= '' then
  redis.call('SREM', KEYS[5], previousChannelChallengeKey)
end
redis.call('SET', KEYS[1], challengeJson, 'PX', challengeTtlMs)
redis.call('SADD', KEYS[4], challengeKey)
redis.call('EXPIRE', KEYS[4], indexTtlSeconds)
if KEYS[5] ~= '' then
  redis.call('SADD', KEYS[5], challengeKey)
  redis.call('EXPIRE', KEYS[5], indexTtlSeconds)
end

return {1, 0, 0, nowMs + cooldownMs}
`;

// Rolls back a successful admission when the provider fails to deliver the code:
// removes the daily quota entry and the cooldown so the failed attempt does not
// count against the user. Guarded by the challenge id so it never deletes a
// newer challenge/cooldown that replaced this one in the meantime.
const ROLLBACK_SEND_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local challenge = cjson.decode(raw)
if challenge.id ~= ARGV[1] then return 0 end
local expectedCooldownUntil = tonumber(ARGV[2])
local cooldown = tonumber(redis.call('GET', KEYS[2]) or '0')
if expectedCooldownUntil > 0 and cooldown == expectedCooldownUntil then
  redis.call('DEL', KEYS[2])
end
redis.call('DEL', KEYS[1])
redis.call('ZREM', KEYS[3], ARGV[1])
redis.call('SREM', KEYS[4], KEYS[1])
if KEYS[5] ~= '' then
  redis.call('SREM', KEYS[5], KEYS[1])
end
return 1
`;

const INCREMENT_ATTEMPT_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then return -1 end
local challenge = cjson.decode(raw)
if challenge.id ~= ARGV[1] or challenge.consumedAtMs ~= cjson.null then return -1 end
if tonumber(challenge.expiresAtMs or 0) <= tonumber(ARGV[2]) then return -1 end
local attempts = tonumber(challenge.attempts or 0)
if attempts >= tonumber(ARGV[3]) then return attempts end
challenge.attempts = attempts + 1
redis.call('SET', KEYS[1], cjson.encode(challenge), 'KEEPTTL')
return challenge.attempts
`;

const RESERVE_CHALLENGE_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local challenge = cjson.decode(raw)
local nowMs = tonumber(ARGV[1])
if challenge.id ~= ARGV[2] or challenge.consumedAtMs ~= cjson.null then return 0 end
if tonumber(challenge.expiresAtMs or 0) <= nowMs then return 0 end
if tonumber(challenge.attempts or 0) >= tonumber(ARGV[4]) then return 0 end
if challenge.reservedBy and challenge.reservedBy ~= cjson.null and
   tonumber(challenge.reservedUntil or 0) > nowMs then
  return -1
end
challenge.reservedBy = ARGV[3]
challenge.reservedUntil = tonumber(challenge.expiresAtMs)
redis.call('SET', KEYS[1], cjson.encode(challenge), 'KEEPTTL')
return 1
`;

const CONSUME_RESERVED_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local challenge = cjson.decode(raw)
if challenge.id ~= ARGV[1] or challenge.reservedBy ~= ARGV[2] then return 0 end
redis.call('DEL', KEYS[1])
return 1
`;

const RELEASE_RESERVED_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local challenge = cjson.decode(raw)
if challenge.id ~= ARGV[1] or challenge.reservedBy ~= ARGV[2] then return 0 end
challenge.reservedBy = cjson.null
challenge.reservedUntil = cjson.null
redis.call('SET', KEYS[1], cjson.encode(challenge), 'KEEPTTL')
return 1
`;

const decodeChallenge = (
  raw: string,
  scope: OtpChallengeScope,
): OtpChallenge | null => {
  try {
    const stored = JSON.parse(raw) as {
      id?: unknown;
      userId?: unknown;
      channel?: unknown;
      purpose?: unknown;
      codeHash?: unknown;
      attempts?: unknown;
      expiresAtMs?: unknown;
      createdAtMs?: unknown;
      consumedAtMs?: unknown;
      reservedBy?: unknown;
      reservedUntil?: unknown;
    };

    if (
      typeof stored.id !== 'string' ||
      typeof stored.codeHash !== 'string' ||
      typeof stored.expiresAtMs !== 'number' ||
      typeof stored.createdAtMs !== 'number' ||
      stored.channel !== scope.channel ||
      stored.purpose !== scope.purpose ||
      (stored.userId !== null && typeof stored.userId !== 'number')
    ) {
      return null;
    }

    return {
      id: stored.id,
      userId: stored.userId,
      target: scope.target,
      channel: scope.channel,
      purpose: scope.purpose,
      codeHash: stored.codeHash,
      attempts: Number(stored.attempts ?? 0),
      expiresAt: new Date(stored.expiresAtMs),
      createdAt: new Date(stored.createdAtMs),
      consumedAt:
        typeof stored.consumedAtMs === 'number' ? new Date(stored.consumedAtMs) : null,
      ...(typeof stored.reservedBy === 'string' ? { reservedBy: stored.reservedBy } : {}),
      ...(typeof stored.reservedUntil === 'number'
        ? { reservedUntil: stored.reservedUntil }
        : {}),
    };
  } catch {
    return null;
  }
};

export const saveOtpChallenge = async (
  scope: OtpChallengeScope,
  challenge: OtpChallenge,
): Promise<OtpAdmissionResult> => {
  const keys = keysFor(scope);
  const previousChannel = scope.channel === 'sms' ? 'email' : 'sms';
  const previousChannelChallengeKey = keysFor({ ...scope, channel: previousChannel }).challenge;
  // Keep the expired challenge briefly so the API can distinguish OTP_EXPIRED
  // from an OTP that was never issued. The embedded expiresAtMs remains decisive.
  const challengeTtlMs = Math.max(
    1,
    challenge.expiresAt.getTime() + OTP_EXPIRY_RETENTION_MS - Date.now(),
  );
  const serialized = JSON.stringify({
    id: challenge.id,
    userId: challenge.userId,
    channel: challenge.channel,
    purpose: challenge.purpose,
    codeHash: challenge.codeHash,
    attempts: challenge.attempts,
    expiresAtMs: challenge.expiresAt.getTime(),
    createdAtMs: challenge.createdAt.getTime(),
    consumedAtMs: null,
    reservedBy: null,
    reservedUntil: null,
  });

  const result = (await redis.eval(
    SEND_CHALLENGE_SCRIPT,
    6,
    keys.challenge,
    keys.cooldown,
    keys.daily,
    keys.targetIndex,
    keys.userIndex ?? '',
    previousChannelChallengeKey,
    String(Date.now()),
    String(env.auth.otp.resendCooldownSeconds * 1000),
    String(OTP_DAILY_WINDOW_MS),
    String(env.auth.otp.maxSendsPerTargetPerDay),
    serialized,
    String(challengeTtlMs),
    challenge.id,
    keys.challenge,
    String(OTP_INDEX_TTL_SECONDS),
  )) as [number, number, number, number];

  if (Number(result[0]) === 1) {
    // The script writes the challenge key into both lookup indexes.
    return {
      accepted: true,
      cooldownUntilMs: Number(result[3]) || Date.now() + env.auth.otp.resendCooldownSeconds * 1000,
    };
  }

  return {
    accepted: false,
    reason: Number(result[1]) === 1 ? 'cooldown' : 'daily_limit',
    retryAfterSeconds: Math.max(1, Number(result[2]) || 1),
  };
};

export const getOtpChallenge = async (
  scope: OtpChallengeScope,
): Promise<OtpChallenge | null> => {
  const key = keysFor(scope).challenge;
  const raw = await redis.get(key);

  if (raw === null) {
    return null;
  }

  const challenge = decodeChallenge(raw, scope);
  if (challenge === null) {
    await redis.del(key);
    return null;
  }

  return challenge;
};

export const incrementOtpFailedAttempt = async (challenge: OtpChallenge): Promise<number> => {
  const result = await redis.eval(
    INCREMENT_ATTEMPT_SCRIPT,
    1,
    keysFor(challenge).challenge,
    challenge.id,
    String(Date.now()),
    String(env.auth.otp.maxAttempts),
  );
  const attempts = Number(result);

  if (attempts < 0) return -1;
  challenge.attempts = attempts;
  return attempts;
};

export const reserveOtpChallenge = async (challenge: OtpChallenge): Promise<string | null> => {
  const reservationToken = randomUUID();
  const result = Number(
    await redis.eval(
      RESERVE_CHALLENGE_SCRIPT,
      1,
      keysFor(challenge).challenge,
      String(Date.now()),
      challenge.id,
      reservationToken,
      String(env.auth.otp.maxAttempts),
    ),
  );

  if (result !== 1) {
    return null;
  }

  challenge.reservedBy = reservationToken;
  challenge.reservedUntil = challenge.expiresAt.getTime();
  return reservationToken;
};

const removeFromIndexes = async (challenge: OtpChallenge): Promise<void> => {
  const keys = keysFor(challenge);
  const members = [keys.targetIndex];
  if (keys.userIndex !== null) members.push(keys.userIndex);
  await Promise.all(members.map((indexKey) => redis.srem(indexKey, keys.challenge)));
};

export const consumeReservedOtpChallenge = async (
  challenge: OtpChallenge,
  reservationToken: string,
): Promise<boolean> => {
  const consumed = Number(
    await redis.eval(
      CONSUME_RESERVED_SCRIPT,
      1,
      keysFor(challenge).challenge,
      challenge.id,
      reservationToken,
    ),
  ) === 1;

  if (consumed) {
    await removeFromIndexes(challenge);
  }

  return consumed;
};

export const releaseOtpChallengeReservation = async (
  challenge: OtpChallenge,
  reservationToken: string,
): Promise<void> => {
  await redis.eval(
    RELEASE_RESERVED_SCRIPT,
    1,
    keysFor(challenge).challenge,
    challenge.id,
    reservationToken,
  );
  delete challenge.reservedBy;
  delete challenge.reservedUntil;
};

export const removeOtpChallenge = async (challenge: OtpChallenge): Promise<void> => {
  const key = keysFor(challenge).challenge;
  const raw = await redis.get(key);
  if (raw === null) return;

  const current = decodeChallenge(raw, challenge);
  if (current?.id === challenge.id) {
    await redis.del(key);
    await removeFromIndexes(challenge);
  }
};

/**
 * Reverts the daily quota entry and cooldown written when the challenge was
 * admitted, used when delivery fails so the failed send is not counted.
 */
export const rollbackOtpChallenge = async (
  challenge: OtpChallenge,
  cooldownUntilMs: number,
): Promise<boolean> => {
  const keys = keysFor(challenge);
  const result = Number(
    await redis.eval(
      ROLLBACK_SEND_SCRIPT,
      5,
      keys.challenge,
      keys.cooldown,
      keys.daily,
      keys.targetIndex,
      keys.userIndex ?? '',
      challenge.id,
      String(cooldownUntilMs),
    ),
  );

  return result === 1;
};

const removeIndexedChallenges = async (indexKey: string): Promise<void> => {
  const challengeKeys = await redis.smembers(indexKey);
  if (challengeKeys.length === 0) {
    await redis.del(indexKey);
    return;
  }

  const records = await redis.mget(...challengeKeys);
  const userIndexRemovals = new Map<string, string[]>();
  const targetIndexRemovals = new Map<string, string[]>();

  for (let index = 0; index < challengeKeys.length; index += 1) {
    const raw = records[index];
    const challengeKey = challengeKeys[index];
    if (challengeKey === undefined) continue;

    if (raw !== null) {
      try {
        const stored = JSON.parse(raw) as { userId?: unknown };
        if (typeof stored.userId === 'number') {
          const userIndex = redisKey(`otp:index:user:${stored.userId}`);
          const entries = userIndexRemovals.get(userIndex) ?? [];
          entries.push(challengeKey);
          userIndexRemovals.set(userIndex, entries);
        }
      } catch {
        // Malformed/expired challenge records are still removed from the index.
      }
    }

    // The digest is the final key segment, so stale index members can still be
    // detached even when their challenge payload has already expired.
    const digestFromKey = challengeKey.split(':').at(-1);
    if (digestFromKey !== undefined && /^[a-f0-9]{64}$/i.test(digestFromKey)) {
      const targetIndex = redisKey(`otp:index:target:${digestFromKey}`);
      const entries = targetIndexRemovals.get(targetIndex) ?? [];
      entries.push(challengeKey);
      targetIndexRemovals.set(targetIndex, entries);
    }
  }

  const pipeline = redis.pipeline();
  pipeline.del(...challengeKeys);
  pipeline.del(indexKey);
  for (const [userIndex, challengeKeysForUser] of userIndexRemovals) {
    pipeline.srem(userIndex, ...challengeKeysForUser);
  }
  for (const [targetIndex, challengeKeysForTarget] of targetIndexRemovals) {
    pipeline.srem(targetIndex, ...challengeKeysForTarget);
  }
  await pipeline.exec();
};

export const deleteOtpChallengesForAccount = async (
  userId: number,
  oldTargets: readonly string[] = [],
): Promise<void> => {
  const targetIndexKeys = oldTargets.map((target) =>
    redisKey(`otp:index:target:${targetDigest(target)}`),
  );
  const userIndexKey = redisKey(`otp:index:user:${userId}`);

  await removeIndexedChallenges(userIndexKey);
  for (const targetIndexKey of new Set(targetIndexKeys)) {
    await removeIndexedChallenges(targetIndexKey);
  }
};
