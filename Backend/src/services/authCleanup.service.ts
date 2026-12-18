import { Op } from 'sequelize';
import { env } from '../config/env';
import { OtpCode, RefreshToken, Session } from '../models/auth.models';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AuthCleanupResult {
  otpCodes: number;
  refreshTokens: number;
  sessions: number;
}

export const cleanupAuth = async (now: Date = new Date()): Promise<AuthCleanupResult> => {
  const retentionCutoff = new Date(
    now.getTime() - env.auth.cleanup.retentionDays * DAY_MS,
  );

  const otpCodes = await OtpCode.destroy({
    where: { expiresAt: { [Op.lt]: now } },
  });
  const refreshTokens = await RefreshToken.destroy({
    where: { expiresAt: { [Op.lt]: retentionCutoff } },
  });
  const sessions = await Session.destroy({
    where: { absoluteExpiresAt: { [Op.lt]: retentionCutoff } },
  });

  return { otpCodes, refreshTokens, sessions };
};
