import type { EmailProvider } from './email.types';
import type { OtpPurpose } from '../../models/auth.models';

export class ConsoleEmailProvider implements EmailProvider {
  async sendOtp(
    to: string,
    code: string,
    ttlSeconds: number,
    purpose: OtpPurpose = 'register',
  ): Promise<void> {
    console.info(`[email:console] OTP for ${to} [${purpose}] (${ttlSeconds}s): ${code}`);
  }
}
