import type { OtpPurpose } from '../../models/auth.models';

export interface SmsProvider {
  sendOtp(
    phone: string,
    code: string,
    ttlSeconds: number,
    purpose: OtpPurpose,
    appName?: string,
  ): Promise<void>;
  sendMessage(phone: string, content: string): Promise<void>;
}
