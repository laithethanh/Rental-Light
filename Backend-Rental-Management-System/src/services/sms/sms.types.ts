import type { OtpPurpose } from '../../models/auth.models';

export interface SmsProvider {
  sendOtp(phone: string, code: string, ttlSeconds: number, purpose: OtpPurpose): Promise<void>;
}
