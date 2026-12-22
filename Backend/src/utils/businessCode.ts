import { randomInt } from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

const randomSuffix = (): string => {
  let suffix = '';

  for (let index = 0; index < CODE_LENGTH; index += 1) {
    suffix += ALPHABET[randomInt(ALPHABET.length)];
  }

  return suffix;
};

const datePart = (date: Date): string => {
  const year = `${date.getUTCFullYear()}`.slice(-2);
  const month = `${date.getUTCMonth() + 1}`.padStart(2, '0');
  const day = `${date.getUTCDate()}`.padStart(2, '0');
  return `${year}${month}${day}`;
};

/**
 * Mã nghi���p v���- ng���_n, d���- �`��c vA� cA3 th��� �`��c to cho khA?ch.
 * V�� d���!: DEP250101A7K2M9. KhA'ng dA1ng I/O/0/1 �`��� trA�nh nh���m lA�n.
 */
export const generateBusinessCode = (
  prefix: 'DEP' | 'PAY' | 'CON' | 'BIL' | 'RFD' | 'POT',
  now = new Date(),
): string =>
  `${prefix}${datePart(now)}${randomSuffix()}`;
