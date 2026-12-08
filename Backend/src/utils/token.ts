import { createHash, randomBytes } from 'node:crypto';

const REFRESH_TOKEN_BYTE_LENGTH = 48;
const ATTEMPT_KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

export const generateRefreshToken = (): string =>
  randomBytes(REFRESH_TOKEN_BYTE_LENGTH).toString('base64url');

export const hashRefreshToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

export const isValidAttemptKey = (value: string | null | undefined): value is string =>
  typeof value === 'string' && ATTEMPT_KEY_PATTERN.test(value);

export const hashAttemptKey = (attemptKey: string): string =>
  createHash('sha256').update(attemptKey).digest('hex');
