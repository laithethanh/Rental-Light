import { createHash, randomBytes } from 'node:crypto';

const REFRESH_TOKEN_BYTE_LENGTH = 48;

export const generateRefreshToken = (): string =>
  randomBytes(REFRESH_TOKEN_BYTE_LENGTH).toString('base64url');

export const hashRefreshToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
