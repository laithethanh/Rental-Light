import type { SmsProvider } from './sms.types';
import type { OtpPurpose } from '../../models/auth.models';

export class ConsoleSmsProvider implements SmsProvider {
  async sendOtp(
    phone: string,
    code: string,
    ttlSeconds: number,
    purpose: OtpPurpose = 'register',
  ): Promise<void> {
    console.info(`[sms:console] OTP for ${phone} [${purpose}] (${ttlSeconds}s): ${code}`);
  }
}
