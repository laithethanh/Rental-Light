import { describe, expect, it } from 'vitest';
import {
  formatVietnamDateTime,
  getVietnamTimeParts,
  nowInVietnam,
  parseUtcDate,
  toVietnamISOString,
  vietnamTimeToUtc,
  VIETNAM_UTC_OFFSET,
  VIETNAM_TIME_ZONE,
} from '../../utils/dateTime';

describe('DateTime utils', () => {
  it('giữ nguyên Date hợp lệ và tạo bản sao', () => {
    const input = new Date('2026-01-01T00:00:00.000Z');
    const parsed = parseUtcDate(input);

    expect(parsed).toEqual(input);
    expect(parsed).not.toBe(input);
  });

  it('nhận timestamp và chuỗi có múi giờ', () => {
    expect(parseUtcDate(0).toISOString()).toBe('1970-01-01T00:00:00.000Z');
    expect(parseUtcDate('2026-01-01T05:00:00+07:00').toISOString()).toBe(
      '2025-12-31T22:00:00.000Z',
    );
  });

  it('coi chuỗi không có múi giờ là UTC', () => {
    expect(parseUtcDate('2026-01-01').toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(parseUtcDate('2026-01-01 12:30:00').toISOString()).toBe(
      '2026-01-01T12:30:00.000Z',
    );
  });

  it('từ chối đầu vào không hợp lệ', () => {
    expect(() => parseUtcDate(new Date('invalid'))).toThrow(RangeError);
    expect(() => parseUtcDate('')).toThrow(/empty string/);
    expect(() => parseUtcDate('   ')).toThrow(/empty string/);
    expect(() => parseUtcDate('not-a-date')).toThrow(/Invalid date input/);
  });

  it('tách phần thời gian theo múi giờ Việt Nam', () => {
    const parts = getVietnamTimeParts('2026-01-01T00:00:00Z');

    expect(VIETNAM_TIME_ZONE).toBe('Asia/Ho_Chi_Minh');
    expect(parts).toEqual({
      year: 2026,
      month: 1,
      day: 1,
      hour: 7,
      minute: 0,
      second: 0,
      weekday: 'Thursday',
    });
  });

  it('định dạng ngày giờ Việt Nam', () => {
    expect(formatVietnamDateTime('2026-01-01T00:00:00Z')).toBe('01/01/2026 07:00:00');
    expect(toVietnamISOString('2026-01-01T00:00:00Z')).toBe(
      `2026-01-01T07:00:00${VIETNAM_UTC_OFFSET}`,
    );
  });

  it('chuyển giờ Việt Nam sang UTC', () => {
    expect(vietnamTimeToUtc('2026-01-01 07:00:00').toISOString()).toBe(
      '2026-01-01T00:00:00.000Z',
    );
    expect(vietnamTimeToUtc('2026-01-01T07:00:00').toISOString()).toBe(
      '2026-01-01T00:00:00.000Z',
    );
    expect(vietnamTimeToUtc('2026-01-01T00:00:00Z').toISOString()).toBe(
      '2026-01-01T00:00:00.000Z',
    );
  });

  it('từ chối chuỗi rỗng khi chuyển giờ Việt Nam', () => {
    expect(() => vietnamTimeToUtc('')).toThrow(/empty string/);
  });

  it('trả về thời gian hiện tại theo múi giờ Việt Nam', () => {
    const now = nowInVietnam();

    expect(now.year).toBeGreaterThanOrEqual(2020);
    expect(now.month).toBeGreaterThanOrEqual(1);
    expect(now.month).toBeLessThanOrEqual(12);
    expect(now.weekday.length).toBeGreaterThan(0);
  });
});
