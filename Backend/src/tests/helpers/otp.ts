import { createHmac, randomUUID } from 'node:crypto';

import { env } from '../../config/env';
import type { OtpPurpose } from '../../models/auth.models';
import { redis, redisKey } from '../../config/redis';
import {
  getOtpChallenge,
  removeOtpChallenge,
  saveOtpChallenge,
  type OtpChallenge,
  type OtpChallengeScope,
} from '../../services/otp.store';
import { hashOtpCode } from '../../utils/otp';

export interface CreateTestOtpInput {
  userId: number | null;
  target: string;
  channel: 'sms' | 'email';
  purpose: OtpPurpose;
  code?: string;
  attempts?: number;
  createdAt?: Date;
  expiresAt?: Date;
  /** Keep rate-limit counters when a test intentionally exercises OTP admission. */
  preserveAdmissionState?: boolean;
}

export const otpScopeOf = (input: OtpChallengeScope): OtpChallengeScope => ({
  userId: input.userId,
  target: input.target,
  channel: input.channel,
  purpose: input.purpose,
});

export const createTestOtp = async (input: CreateTestOtpInput): Promise<OtpChallenge> => {
  const createdAt = input.createdAt ?? new Date();
  const challenge: OtpChallenge = {
    id: randomUUID(),
    userId: input.userId,
    target: input.target,
    channel: input.channel,
    purpose: input.purpose,
    codeHash: hashOtpCode(input.code ?? '123456', env.auth.otp.hashPepper),
    attempts: input.attempts ?? 0,
    expiresAt: input.expiresAt ?? new Date(Date.now() + env.auth.otp.ttlSeconds * 1000),
    createdAt,
    consumedAt: null,
  };

  const digest = createHmac('sha256', env.auth.otp.hashPepper)
    .update(input.target.trim().toLowerCase())
    .digest('hex');
  const owner = input.userId === null ? 'guest' : String(input.userId);
  const cooldownKey = redisKey(`otp:cooldown:${input.purpose}:${owner}:${digest}`);
  const dailyKey = redisKey(`otp:daily:${input.purpose}:${digest}`);

  // Fixtures should not be blocked by stale admission state from previous tests.
  // Tests that exercise cooldown/daily limits explicitly preserve that state.
  if (input.preserveAdmissionState !== true) {
    await redis.del(cooldownKey, dailyKey);
  }

  const admission = await saveOtpChallenge(otpScopeOf(input), challenge);
  if (!admission.accepted) {
    throw new Error(`Unable to seed test OTP challenge: ${admission.reason}`);
  }

  if (input.preserveAdmissionState !== true) {
    await Promise.all([redis.del(cooldownKey), redis.zrem(dailyKey, challenge.id)]);
  }

  return challenge;
};

export const getTestOtp = (input: OtpChallengeScope): Promise<OtpChallenge | null> =>
  getOtpChallenge(otpScopeOf(input));

export const removeTestOtp = (challenge: OtpChallenge): Promise<void> =>
  removeOtpChallenge(challenge);
