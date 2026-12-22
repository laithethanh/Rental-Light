import { Resend } from 'resend';
import { logger } from '../../utils/logger';
import type { EmailProvider } from './email.types';
import type { OtpPurpose } from '../../models/auth.models';
import { getOtpEmailContent } from '../otpMessage';

interface ResendEmailProviderOptions {
  apiKey: string;
  fromName: string;
  fromEmail: string;
  appName: string;
}

export class ResendEmailProvider implements EmailProvider {
  private readonly client: Resend;

  constructor(private readonly options: ResendEmailProviderOptions) {
    this.client = new Resend(options.apiKey);
  }

  async sendOtp(
    to: string,
    code: string,
    ttlSeconds: number,
    purpose: OtpPurpose = 'register',
    appName?: string,
  ): Promise<void> {
    const { subject, text, html } = getOtpEmailContent(
      purpose,
      appName ?? this.options.appName,
      code,
      ttlSeconds,
    );

    let response: unknown;

    try {
      response = await this.client.emails.send({
        from: `${this.options.fromName} <${this.options.fromEmail}>`,
        to,
        subject,
        text,
        html,
      });
    } catch {
      logger.error('external_provider_failure', {
        provider: 'resend',
        operation: 'send_otp',
        reason: 'request_error',
      });
      throw new Error('Resend email delivery failed');
    }

    if (typeof response !== 'object' || response === null) {
      logger.error('external_provider_failure', {
        provider: 'resend',
        operation: 'send_otp',
        reason: 'invalid_response',
      });
      throw new Error('Resend returned an invalid response');
    }

    const payload = response as {
      data?: unknown;
      error?: unknown;
    };

    if (payload.error !== null && payload.error !== undefined) {
      logger.error('external_provider_failure', {
        provider: 'resend',
        operation: 'send_otp',
        reason: 'provider_rejected',
      });
      throw new Error('Resend email delivery failed');
    }

    if (typeof payload.data !== 'object' || payload.data === null) {
      logger.error('external_provider_failure', {
        provider: 'resend',
        operation: 'send_otp',
        reason: 'invalid_response',
      });
      throw new Error('Resend returned an invalid response');
    }

    const data = payload.data as { id?: unknown };

    if (typeof data.id !== 'string' || data.id === '') {
      logger.error('external_provider_failure', {
        provider: 'resend',
        operation: 'send_otp',
        reason: 'invalid_response',
      });
      throw new Error('Resend returned an invalid response');
    }
  }

  async sendMessage(to: string, subject: string, text: string): Promise<void> {
    let response: unknown;

    try {
      response = await this.client.emails.send({
        from: `${this.options.fromName} <${this.options.fromEmail}>`,
        to,
        subject,
        text,
      });
    } catch {
      logger.error('external_provider_failure', {
        provider: 'resend',
        operation: 'send_message',
        reason: 'request_error',
      });
      throw new Error('Resend email delivery failed');
    }

    const payload = response as { data?: unknown; error?: unknown };

    if (
      typeof payload !== 'object' ||
      payload === null ||
      payload.error !== null && payload.error !== undefined ||
      typeof payload.data !== 'object' ||
      payload.data === null
    ) {
      logger.error('external_provider_failure', {
        provider: 'resend',
        operation: 'send_message',
        reason: 'invalid_response',
      });
      throw new Error('Resend returned an invalid response');
    }
  }
}
