import { describe, expect, it } from 'vitest';
import { classifyTokenReplay, type ReplayTokenState } from '../../services/session.replay';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const GRACE_SECONDS = 30;

const tokenState = (overrides: Partial<ReplayTokenState> = {}): ReplayTokenState => ({
  usedAt: null,
  revokedAt: null,
  expiresAt: new Date(NOW.getTime() + 60_000),
  revokeReason: null,
  graceAttemptHash: null,
  ...overrides,
});

const rotatedAt = (offsetMs: number) =>
  new Date(NOW.getTime() - offsetMs);

describe('Session replay', () => {
  it('active token past expiry is expired', () => {
    const decision = classifyTokenReplay(
      tokenState({ expiresAt: new Date(NOW.getTime() - 1) }),
      NOW,
      GRACE_SECONDS,
      null,
    );

    expect(decision).toEqual({ kind: 'expired' });
  });

  it('active token marked used is inconsistent', () => {
    const decision = classifyTokenReplay(
      tokenState({ usedAt: NOW }),
      NOW,
      GRACE_SECONDS,
      null,
    );

    expect(decision).toEqual({ kind: 'inconsistent' });
  });

  it('active token still usable is invalid', () => {
    const decision = classifyTokenReplay(tokenState(), NOW, GRACE_SECONDS, null);

    expect(decision).toEqual({ kind: 'invalid' });
  });

  it('revoked token with non-rotation reason is revoked', () => {
    const decision = classifyTokenReplay(
      tokenState({ revokedAt: NOW, revokeReason: 'logout' }),
      NOW,
      GRACE_SECONDS,
      null,
    );

    expect(decision).toEqual({ kind: 'revoked' });
  });

  it('rotated token outside grace window is reuse', () => {
    const decision = classifyTokenReplay(
      tokenState({ revokedAt: rotatedAt(GRACE_SECONDS * 1000 + 1), revokeReason: 'rotated' }),
      NOW,
      GRACE_SECONDS,
      'a'.repeat(64),
    );

    expect(decision).toEqual({ kind: 'reuse' });
  });

  it('rotated token exactly at grace boundary is recoverable', () => {
    const hash = 'b'.repeat(64);
    const decision = classifyTokenReplay(
      tokenState({
        revokedAt: rotatedAt(GRACE_SECONDS * 1000),
        revokeReason: 'rotated',
        graceAttemptHash: hash,
      }),
      NOW,
      GRACE_SECONDS,
      hash,
    );

    expect(decision).toEqual({ kind: 'grace_recover' });
  });

  it('rotated token inside grace with matching attempt hash recovers', () => {
    const hash = 'c'.repeat(64);
    const decision = classifyTokenReplay(
      tokenState({
        revokedAt: rotatedAt(5_000),
        revokeReason: 'rotated',
        graceAttemptHash: hash,
      }),
      NOW,
      GRACE_SECONDS,
      hash,
    );

    expect(decision).toEqual({ kind: 'grace_recover' });
  });

  it('rotated token inside grace without attempt hash retries', () => {
    const decision = classifyTokenReplay(
      tokenState({
        revokedAt: rotatedAt(5_000),
        revokeReason: 'rotated',
        graceAttemptHash: 'd'.repeat(64),
      }),
      NOW,
      GRACE_SECONDS,
      null,
    );

    expect(decision).toEqual({ kind: 'grace_retry' });
  });

  it('rotated token inside grace with mismatched attempt hash retries', () => {
    const decision = classifyTokenReplay(
      tokenState({
        revokedAt: rotatedAt(5_000),
        revokeReason: 'rotated',
        graceAttemptHash: 'e'.repeat(64),
      }),
      NOW,
      GRACE_SECONDS,
      'f'.repeat(64),
    );

    expect(decision).toEqual({ kind: 'grace_retry' });
  });

  it('rotated token with no stored attempt hash retries even with attempt hash', () => {
    const decision = classifyTokenReplay(
      tokenState({ revokedAt: rotatedAt(5_000), revokeReason: 'rotated' }),
      NOW,
      GRACE_SECONDS,
      'f'.repeat(64),
    );

    expect(decision).toEqual({ kind: 'grace_retry' });
  });
});
