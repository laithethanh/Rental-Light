export interface ReplayTokenState {
  usedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
  revokeReason: string | null;
  graceAttemptHash: string | null;
}

export type ReplayDecision =
  | { kind: 'expired' }
  | { kind: 'inconsistent' }
  | { kind: 'invalid' }
  | { kind: 'revoked' }
  | { kind: 'reuse' }
  | { kind: 'grace_recover' }
  | { kind: 'grace_retry' };

/**
 * Quyết định cách xử lý một token không thể rotate được.
 * Hàm thuần (không I/O) để dễ kiểm thử toàn bộ ma trận trạng thái.
 */
export const classifyTokenReplay = (
  token: ReplayTokenState,
  now: Date,
  graceSeconds: number,
  attemptHash: string | null,
): ReplayDecision => {
  if (token.revokedAt === null) {
    if (token.expiresAt.getTime() <= now.getTime()) {
      return { kind: 'expired' };
    }

    if (token.usedAt !== null) {
      return { kind: 'inconsistent' };
    }

    return { kind: 'invalid' };
  }

  if (token.revokeReason !== 'rotated') {
    return { kind: 'revoked' };
  }

  if (now.getTime() - token.revokedAt.getTime() > graceSeconds * 1000) {
    return { kind: 'reuse' };
  }

  if (
    attemptHash !== null &&
    token.graceAttemptHash !== null &&
    attemptHash === token.graceAttemptHash
  ) {
    return { kind: 'grace_recover' };
  }

  return { kind: 'grace_retry' };
};
