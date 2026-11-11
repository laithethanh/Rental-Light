import type { EmailProvider } from './email.types';

export class ConsoleEmailProvider implements EmailProvider {
  async sendOtp(to: string, code: string, ttlSeconds: number): Promise<void> {
    console.info(`[email:console] OTP for ${to} (${ttlSeconds}s): ${code}`);
  }
}
