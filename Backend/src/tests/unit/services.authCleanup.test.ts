import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Op } from 'sequelize';
import { env } from '../../config/env';

const mocks = vi.hoisted(() => ({
  destroyOtp: vi.fn(),
  destroyRefresh: vi.fn(),
  destroySession: vi.fn(),
}));

vi.mock('../../models/auth.models', () => ({
  OtpCode: { destroy: mocks.destroyOtp },
  RefreshToken: { destroy: mocks.destroyRefresh },
  Session: { destroy: mocks.destroySession },
}));

import { cleanupAuth } from '../../services/authCleanup.service';

const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(() => {
  mocks.destroyOtp.mockResolvedValue(2);
  mocks.destroyRefresh.mockResolvedValue(3);
  mocks.destroySession.mockResolvedValue(4);
});

describe('auth cleanup', () => {
  it('removes expired OTPs and session data past the retention window', async () => {
    const now = new Date('2026-06-01T12:00:00.000Z');

    await expect(cleanupAuth(now)).resolves.toEqual({
      otpCodes: 2,
      refreshTokens: 3,
      sessions: 4,
    });

    const retentionCutoff = new Date(
      now.getTime() - env.auth.cleanup.retentionDays * DAY_MS,
    );

    expect(mocks.destroyOtp).toHaveBeenCalledWith({
      where: { expiresAt: { [Op.lt]: now } },
    });
    expect(mocks.destroyRefresh).toHaveBeenCalledWith({
      where: { expiresAt: { [Op.lt]: retentionCutoff } },
    });
    expect(mocks.destroySession).toHaveBeenCalledWith({
      where: { absoluteExpiresAt: { [Op.lt]: retentionCutoff } },
    });
    expect(mocks.destroyRefresh.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.destroySession.mock.invocationCallOrder[0] ?? Infinity,
    );
  });
});
