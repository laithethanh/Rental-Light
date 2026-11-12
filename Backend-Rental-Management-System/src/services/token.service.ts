import { randomUUID } from 'node:crypto';
import jwt, { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';
import { env } from '../config/env';
import { appError } from '../utils/AppError';

export interface AccessTokenPayload {
  userId: number;
  sessionId: number;
  tokenId: string;
}

interface AccessTokenClaims extends jwt.JwtPayload {
  sid?: unknown;
  type?: unknown;
}

export const getAccessTokenTtlSeconds = (): number =>
  env.auth.accessToken.ttlMinutes * 60;

export const signAccessToken = (userId: number, sessionId: number): string =>
  jwt.sign(
    {
      sid: String(sessionId),
      type: 'access',
    },
    env.auth.accessToken.secret,
    {
      algorithm: 'HS256',
      subject: String(userId),
      jwtid: randomUUID(),
      expiresIn: getAccessTokenTtlSeconds(),
      issuer: env.auth.accessToken.issuer,
      audience: env.auth.accessToken.audience,
    },
  );

export const verifyAccessToken = (token: string): AccessTokenPayload => {
  let decoded: string | jwt.JwtPayload;

  try {
    decoded = jwt.verify(token, env.auth.accessToken.secret, {
      algorithms: ['HS256'],
      issuer: env.auth.accessToken.issuer,
      audience: env.auth.accessToken.audience,
    });
  } catch (error) {
    if (error instanceof TokenExpiredError) {
      throw appError('TOKEN_EXPIRED');
    }

    if (error instanceof JsonWebTokenError) {
      throw appError('TOKEN_INVALID');
    }

    throw error;
  }

  if (typeof decoded === 'string') {
    throw appError('TOKEN_INVALID');
  }

  const claims = decoded as AccessTokenClaims;
  const userId = Number(claims.sub);
  const sessionId = Number(claims.sid);
  const tokenId = claims.jti;

  if (
    claims.type !== 'access' ||
    !Number.isInteger(userId) ||
    userId <= 0 ||
    !Number.isInteger(sessionId) ||
    sessionId <= 0 ||
    typeof tokenId !== 'string' ||
    tokenId === ''
  ) {
    throw appError('TOKEN_INVALID');
  }

  return { userId, sessionId, tokenId };
};
