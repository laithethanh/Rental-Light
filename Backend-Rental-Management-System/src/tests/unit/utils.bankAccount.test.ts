import { describe, expect, it } from 'vitest';

import {
  isValidAccountHolder,
  isValidBankAccountNumber,
  isValidBankName,
  maskBankAccountNumber,
  normalizeAccountHolder,
  normalizeBankAccountNumber,
  normalizeBankName,
} from '../../utils/bankAccount';

describe('bank account utils', () => {
  it('normalizes spaces and separators out of the account number', () => {
    expect(normalizeBankAccountNumber(' 0123 456-789 ')).toBe('0123456789');
  });

  it('accepts 6 to 19 digit account numbers', () => {
    expect(isValidBankAccountNumber('123456')).toBe(true);
    expect(isValidBankAccountNumber('1234567890123456789')).toBe(true);
    expect(isValidBankAccountNumber('12345')).toBe(false);
    expect(isValidBankAccountNumber('12345678901234567890')).toBe(false);
    expect(isValidBankAccountNumber('12345a')).toBe(false);
  });

  it('masks all but the last four digits', () => {
    expect(maskBankAccountNumber('0123456789')).toBe('******6789');
    expect(maskBankAccountNumber('123456')).toBe('**3456');
    expect(maskBankAccountNumber('1234')).toBe('**34');
    expect(maskBankAccountNumber('12')).toBe('**');
  });

  it('normalizes Vietnamese account holder names to uppercase ASCII', () => {
    expect(normalizeAccountHolder('  Nguyễn   Văn Đức  ')).toBe('NGUYEN VAN DUC');
    expect(normalizeAccountHolder('ĐỖ THỊ HÀ')).toBe('DO THI HA');
  });

  it('validates account holder and bank name', () => {
    expect(isValidAccountHolder('NGUYEN VAN DUC')).toBe(true);
    expect(isValidAccountHolder('AB')).toBe(false);
    expect(isValidAccountHolder('NGUYEN <VAN>')).toBe(false);
    expect(isValidBankName('Vietcombank')).toBe(true);
    expect(isValidBankName('')).toBe(false);
  });

  it('collapses whitespace in bank names', () => {
    expect(normalizeBankName('  Vietcombank   Chi nhánh 1 ')).toBe(
      'Vietcombank Chi nhánh 1',
    );
  });
});
