import type { OtpPurpose } from '../../models/auth.models';

export interface EmailProvider {
  sendOtp(
    to: string,
    code: string,
    ttlSeconds: number,
    purpose: OtpPurpose,
    appName?: string,
  ): Promise<void>;
  sendMessage(to: string, subject: string, text: string): Promise<void>;
}
