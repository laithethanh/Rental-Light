import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

const OTP_CODE_LENGTH = 6;
const OTP_MAX_EXCLUSIVE = 10 ** OTP_CODE_LENGTH;

export const generateOtpCode = (): string =>
  randomInt(0, OTP_MAX_EXCLUSIVE).toString().padStart(OTP_CODE_LENGTH, '0');

export const hashOtpCode = (code: string, pepper: string): string =>
  createHmac('sha256', pepper).update(code).digest('hex');

export const verifyOtpCode = (code: string, expectedHash: string, pepper: string): boolean => {
  const actualHash = hashOtpCode(code, pepper);
  const actualBuffer = Buffer.from(actualHash, 'hex');
  const expectedBuffer = Buffer.from(expectedHash, 'hex');

  return (
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer)
  );
};

const maskPhone = (phone: string): string => {
  const visiblePrefix = phone.slice(0, 5);
  const visibleSuffix = phone.slice(-4);
  const hiddenLength = Math.max(0, phone.length - visiblePrefix.length - visibleSuffix.length);

  return `${visiblePrefix}${'*'.repeat(hiddenLength)}${visibleSuffix}`;
};

const maskEmail = (email: string): string => {
  const atIndex = email.indexOf('@');

  if (atIndex <= 0) {
    return '***';
  }

  const localPart = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  const visibleLocalPart = localPart.slice(0, 1);

  return `${visibleLocalPart}***@${domain}`;
};

export const maskOtpTarget = (channel: 'sms' | 'email', target: string): string =>
  channel === 'sms' ? maskPhone(target) : maskEmail(target);
