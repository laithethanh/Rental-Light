import { parsePhoneNumberFromString } from 'libphonenumber-js';

export type PhoneNormalizationResult =
  | { ok: true; value: string }
  | { ok: false; reason: string };

const VIETNAM_COUNTRY_CODE = 'VN';
const VIETNAM_DIAL_CODE = '+84';

export const normalizeVietnamesePhone = (input: string): PhoneNormalizationResult => {
  const compact = input.trim().replace(/[\s().-]/g, '');

  if (compact === '') {
    return { ok: false, reason: 'Số điện thoại không được để trống.' };
  }

  const candidate = compact.startsWith('0084')
    ? `+${compact.slice(2)}`
    : compact.startsWith('84')
      ? `+${compact}`
      : compact;

  const phoneNumber = parsePhoneNumberFromString(candidate, VIETNAM_COUNTRY_CODE);

  if (
    phoneNumber === undefined ||
    phoneNumber.country !== VIETNAM_COUNTRY_CODE ||
    !phoneNumber.isValid()
  ) {
    return { ok: false, reason: 'Số điện thoại Việt Nam không hợp lệ.' };
  }

  return { ok: true, value: phoneNumber.number };
};

export const toVietnameseLocalPhone = (e164Phone: string): string => {
  if (e164Phone.startsWith(VIETNAM_DIAL_CODE)) {
    return `0${e164Phone.slice(VIETNAM_DIAL_CODE.length)}`;
  }

  return e164Phone;
};
