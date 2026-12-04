const NON_DIGIT = /\D/g;
const COMBINING_MARKS = /[\u0300-\u036f]/g;
const MULTIPLE_SPACES = /\s+/g;
const INVALID_HOLDER = /[^A-Z0-9 .'-]/;

export const normalizeBankAccountNumber = (value: string): string =>
  value.replace(NON_DIGIT, '');

export const isValidBankAccountNumber = (value: string): boolean =>
  /^\d{6,19}$/.test(value);

export const maskBankAccountNumber = (value: string): string => {
  if (value.length <= 2) {
    return '*'.repeat(value.length);
  }

  if (value.length <= 4) {
    return `${'*'.repeat(value.length - 2)}${value.slice(-2)}`;
  }

  return `${'*'.repeat(value.length - 4)}${value.slice(-4)}`;
};

export const normalizeAccountHolder = (value: string): string =>
  value
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(MULTIPLE_SPACES, ' ')
    .trim();

export const isValidAccountHolder = (value: string): boolean =>
  value.length >= 3 && value.length <= 100 && !INVALID_HOLDER.test(value);

export const normalizeBankName = (value: string): string =>
  value.replace(MULTIPLE_SPACES, ' ').trim();

export const isValidBankName = (value: string): boolean =>
  value.length >= 1 && value.length <= 100;
