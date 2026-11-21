import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import {
  getAccessTokenTtlSeconds,
  signAccessToken,
  verifyAccessToken,
} from '../../services/token.service';

const signWith = (
  payload: Record<string, unknown>,
  options: jwt.SignOptions = {},
): string =>
  jwt.sign(payload, env.auth.accessToken.secret, {
    algorithm: 'HS256',
    issuer: env.auth.accessToken.issuer,
    audience: env.auth.accessToken.audience,
    ...options,
  });

describe('Access token service', () => {
  it('trả về TTL theo cấu hình', () => {
    expect(getAccessTokenTtlSeconds()).toBe(env.auth.accessToken.ttlMinutes * 60);
  });

  it('ký và xác thực token hợp lệ', () => {
    const token = signAccessToken(42, 7);
    const payload = verifyAccessToken(token);

    expect(payload.userId).toBe(42);
    expect(payload.sessionId).toBe(7);
    expect(typeof payload.tokenId).toBe('string');
    expect(payload.tokenId.length).toBeGreaterThan(0);
  });

  it('từ chối token ký bằng secret khác', () => {
    const token = jwt.sign(
      { sid: '7', type: 'access' },
      'another-secret-with-enough-length-here',
      {
        algorithm: 'HS256',
        subject: '42',
        jwtid: 'id',
        issuer: env.auth.accessToken.issuer,
        audience: env.auth.accessToken.audience,
      },
    );

    expect(() => verifyAccessToken(token)).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
  });

  it('từ chối token hết hạn', () => {
    const token = signWith({ sid: '7', type: 'access' }, { subject: '42', jwtid: 'id', expiresIn: -1 });

    expect(() => verifyAccessToken(token)).toThrow(
      expect.objectContaining({ code: 'TOKEN_EXPIRED' }),
    );
  });

  it('từ chối sai issuer hoặc audience', () => {
    const wrongIssuer = signWith(
      { sid: '7', type: 'access' },
      { subject: '42', jwtid: 'id', issuer: 'other-issuer' },
    );
    const wrongAudience = signWith(
      { sid: '7', type: 'access' },
      { subject: '42', jwtid: 'id', audience: 'other-audience' },
    );

    expect(() => verifyAccessToken(wrongIssuer)).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
    expect(() => verifyAccessToken(wrongAudience)).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
  });

  it('từ chối token sai loại hoặc thiếu claim', () => {
    const wrongType = signWith({ sid: '7', type: 'refresh' }, { subject: '42', jwtid: 'id' });
    const missingType = signWith({ sid: '7' }, { subject: '42', jwtid: 'id' });
    const missingJti = signWith({ sid: '7', type: 'access' }, { subject: '42' });

    expect(() => verifyAccessToken(wrongType)).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
    expect(() => verifyAccessToken(missingType)).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
    expect(() => verifyAccessToken(missingJti)).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
  });

  it('từ chối sid hoặc subject không phải số nguyên dương', () => {
    const badSid = signWith({ sid: 'abc', type: 'access' }, { subject: '42', jwtid: 'id' });
    const badSubject = signWith({ sid: '7', type: 'access' }, { subject: 'abc', jwtid: 'id' });
    const zeroSubject = signWith({ sid: '7', type: 'access' }, { subject: '0', jwtid: 'id' });

    expect(() => verifyAccessToken(badSid)).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
    expect(() => verifyAccessToken(badSubject)).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
    expect(() => verifyAccessToken(zeroSubject)).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
  });

  it('từ chối chuỗi không phải JWT', () => {
    expect(() => verifyAccessToken('not-a-token')).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
  });
});
