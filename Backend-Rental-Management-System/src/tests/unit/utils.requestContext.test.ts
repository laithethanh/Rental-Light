import { describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { getRequestContext } from '../../utils/requestContext';

const createRequest = (ip: string | undefined, userAgent: string | undefined): Request =>
  ({
    ip,
    get: (name: string) => (name.toLowerCase() === 'user-agent' ? userAgent : undefined),
  }) as unknown as Request;

describe('Request context', () => {
  it('lấy IP và user agent', () => {
    expect(getRequestContext(createRequest('203.0.113.5', 'Mozilla/5.0'))).toEqual({
      ipAddress: '203.0.113.5',
      userAgent: 'Mozilla/5.0',
    });
  });

  it('cắt IP tối đa 45 ký tự', () => {
    const context = getRequestContext(createRequest('1'.repeat(60), undefined));

    expect(context.ipAddress).toHaveLength(45);
  });

  it('cắt user agent tối đa 255 ký tự', () => {
    const context = getRequestContext(createRequest('127.0.0.1', 'a'.repeat(400)));

    expect(context.userAgent).toHaveLength(255);
  });

  it('trả về null khi thiếu dữ liệu', () => {
    expect(getRequestContext(createRequest(undefined, undefined))).toEqual({
      ipAddress: null,
      userAgent: null,
    });
  });
});
