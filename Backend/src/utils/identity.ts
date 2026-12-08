const NON_DIGIT = /\D/g;

export const normalizeIdCardNumber = (value: string): string => value.replace(NON_DIGIT, '');

export const isValidIdCardNumber = (value: string): boolean => /^\d{9}$|^\d{12}$/.test(value);

export const maskIdCardNumber = (value: string): string => {
  if (value.length <= 3) {
    return '*'.repeat(value.length);
  }

  return `${'*'.repeat(value.length - 3)}${value.slice(-3)}`;
};

export const idCardLast3 = (value: string): string => value.slice(-3);
