import { toVietnameseLocalPhone } from '../../utils/phone';
import type { SmsProvider } from './sms.types';

interface SpeedSmsProviderOptions {
  apiUrl: string;
  accessToken: string;
  sender: string;
  smsType: number;
  appName: string;
}

interface SpeedSmsResponse {
  status: string;
  code?: string;
  message?: string;
}

export class SpeedSmsProvider implements SmsProvider {
  constructor(private readonly options: SpeedSmsProviderOptions) {}

  async sendOtp(phone: string, code: string, ttlSeconds: number): Promise<void> {
    const ttlMinutes = Math.ceil(ttlSeconds / 60);
    const content = `Ma OTP dang ky ${this.options.appName} la ${code}. Ma co hieu luc ${ttlMinutes} phut. Khong chia se ma nay voi bat ky ai.`;
    const payload = {
      to: [toVietnameseLocalPhone(phone)],
      content,
      sms_type: this.options.smsType,
      ...(this.options.sender !== '' ? { sender: this.options.sender } : {}),
    };
    const authorization = Buffer.from(`${this.options.accessToken}:`).toString('base64');
    const endpoint = `${this.options.apiUrl.replace(/\/$/, '')}/sms/send`;

    let response: Response;

    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authorization}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new Error('SpeedSMS request failed', { cause: error });
    }

    if (!response.ok) {
      throw new Error(`SpeedSMS returned HTTP ${response.status}`);
    }

    const result = (await response.json()) as SpeedSmsResponse;

    if (result.status !== 'success') {
      throw new Error(
        `SpeedSMS error ${result.code ?? 'unknown'}: ${result.message ?? 'unknown'}`,
      );
    }
  }
}
