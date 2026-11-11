import type { SmsProvider } from './sms.types';

export class ConsoleSmsProvider implements SmsProvider {
  async sendOtp(phone: string, code: string, ttlSeconds: number): Promise<void> {
    console.info(`[sms:console] OTP for ${phone} (${ttlSeconds}s): ${code}`);
  }
}
