import { toVietnameseLocalPhone } from '../../utils/phone';
import type { SmsProvider } from './sms.types';

interface SpeedSmsProviderOptions {
  apiUrl: string;
  accessToken: string;
  sender: string;
  smsType: number;
  appName: string;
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
    } catch {
      throw new Error('SpeedSMS request failed');
    }

    if (!response.ok) {
      throw new Error(`SpeedSMS returned HTTP ${response.status}`);
    }

    let result: unknown;

    try {
      result = await response.json();
    } catch {
      throw new Error('SpeedSMS returned invalid JSON');
    }

    if (typeof result !== 'object' || result === null) {
      throw new Error('SpeedSMS returned an invalid response');
    }

    const resultPayload = result as { status?: unknown; code?: unknown; message?: unknown };

    if (typeof resultPayload.status !== 'string') {
      throw new Error('SpeedSMS returned an invalid response');
    }

    if (resultPayload.status !== 'success') {
      const code = typeof resultPayload.code === 'string' ? resultPayload.code : 'unknown';
      const message =
        typeof resultPayload.message === 'string' ? resultPayload.message : 'unknown';
      throw new Error(`SpeedSMS error ${code}: ${message}`);
    }
  }
}
