import { describe, expect, it } from 'vitest';

import {
  idCardLast3,
  isValidIdCardNumber,
  maskIdCardNumber,
  normalizeIdCardNumber,
} from '../../utils/identity';

describe('identity utils', () => {
  it('normalizes separators out of an id card number', () => {
    expect(normalizeIdCardNumber(' 079 203-001234 ')).toBe('079203001234');
  });

  it('accepts only 9 or 12 digit numbers', () => {
    expect(isValidIdCardNumber('123456789')).toBe(true);
    expect(isValidIdCardNumber('123456789012')).toBe(true);
    expect(isValidIdCardNumber('12345678')).toBe(false);
    expect(isValidIdCardNumber('12345678901')).toBe(false);
    expect(isValidIdCardNumber('12345678901a')).toBe(false);
  });

  it('masks all but the last three digits', () => {
    expect(maskIdCardNumber('079203001234')).toBe('*********234');
    expect(maskIdCardNumber('123456789')).toBe('******789');
    expect(maskIdCardNumber('123')).toBe('***');
  });

  it('returns the last three digits for display', () => {
    expect(idCardLast3('079203001234')).toBe('234');
  });
});
