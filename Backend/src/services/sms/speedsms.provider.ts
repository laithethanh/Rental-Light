import { toVietnameseLocalPhone } from '../../utils/phone';
import { logger } from '../../utils/logger';
import type { SmsProvider } from './sms.types';
import type { OtpPurpose } from '../../models/auth.models';
import { getOtpSmsContent } from '../otpMessage';

interface SpeedSmsProviderOptions {
  apiUrl: string;
  accessToken: string;
  sender: string;
  smsType: number;
  appName: string;
}

export class SpeedSmsProvider implements SmsProvider {
  constructor(private readonly options: SpeedSmsProviderOptions) {}

  async sendOtp(
    phone: string,
    code: string,
    ttlSeconds: number,
    purpose: OtpPurpose = 'register',
    appName?: string,
  ): Promise<void> {
    const content = getOtpSmsContent(
      purpose,
      appName ?? this.options.appName,
      code,
      ttlSeconds,
    );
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
      logger.error('external_provider_failure', {
        provider: 'speedsms',
        operation: 'send_otp',
        reason: 'network_error',
      });
      throw new Error('SpeedSMS request failed');
    }

    if (!response.ok) {
      logger.error('external_provider_failure', {
        provider: 'speedsms',
        operation: 'send_otp',
        reason: 'http_error',
        httpStatus: response.status,
      });
      throw new Error(`SpeedSMS returned HTTP ${response.status}`);
    }

    let result: unknown;

    try {
      result = await response.json();
    } catch {
      logger.error('external_provider_failure', {
        provider: 'speedsms',
        operation: 'send_otp',
        reason: 'invalid_json',
      });
      throw new Error('SpeedSMS returned invalid JSON');
    }

    if (typeof result !== 'object' || result === null) {
      logger.error('external_provider_failure', {
        provider: 'speedsms',
        operation: 'send_otp',
        reason: 'invalid_response',
      });
      throw new Error('SpeedSMS returned an invalid response');
    }

    const resultPayload = result as { status?: unknown };

    if (typeof resultPayload.status !== 'string') {
      logger.error('external_provider_failure', {
        provider: 'speedsms',
        operation: 'send_otp',
        reason: 'invalid_response',
      });
      throw new Error('SpeedSMS returned an invalid response');
    }

    if (resultPayload.status !== 'success') {
      logger.error('external_provider_failure', {
        provider: 'speedsms',
        operation: 'send_otp',
        reason: 'provider_rejected',
      });
      throw new Error('SpeedSMS rejected the request');
    }
  }

  async sendMessage(phone: string, content: string): Promise<void> {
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
      logger.error('external_provider_failure', {
        provider: 'speedsms',
        operation: 'send_message',
        reason: 'network_error',
      });
      throw new Error('SpeedSMS request failed');
    }

    if (!response.ok) {
      logger.error('external_provider_failure', {
        provider: 'speedsms',
        operation: 'send_message',
        reason: 'http_error',
        httpStatus: response.status,
      });
      throw new Error(`SpeedSMS returned HTTP ${response.status}`);
    }

    const result = (await response.json().catch(() => null)) as
      | { status?: unknown }
      | null;

    if (result === null || result.status !== 'success') {
      logger.error('external_provider_failure', {
        provider: 'speedsms',
        operation: 'send_message',
        reason: 'provider_rejected',
      });
      throw new Error('SpeedSMS rejected the request');
    }
  }
}
