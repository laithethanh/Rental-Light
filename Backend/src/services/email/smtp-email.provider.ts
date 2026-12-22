import nodemailer, { type Transporter } from 'nodemailer';
import { logger } from '../../utils/logger';
import type { EmailProvider } from './email.types';
import type { OtpPurpose } from '../../models/auth.models';
import { getOtpEmailContent } from '../otpMessage';

interface SmtpEmailProviderOptions {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
  appName: string;
}

interface SmtpMail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Gửi email qua SMTP (ví dụ Gmail + App Password) khi chưa có domain riêng để
 * verify với các nhà cung cấp API như Resend. Không cần domain, chỉ cần tài
 * khoản email và mật khẩu ứng dụng.
 */
export class SmtpEmailProvider implements EmailProvider {
  private readonly transporter: Transporter;

  constructor(private readonly options: SmtpEmailProviderOptions) {
    this.transporter = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: options.secure,
      auth: {
        user: options.user,
        pass: options.pass,
      },
      pool: true,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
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

    await this.sendMail('send_otp', { to, subject, text, html });
  }

  async sendMessage(to: string, subject: string, text: string): Promise<void> {
    await this.sendMail('send_message', { to, subject, text });
  }

  private async sendMail(
    operation: 'send_otp' | 'send_message',
    mail: SmtpMail,
  ): Promise<void> {
    let info: unknown;

    try {
      info = await this.transporter.sendMail({
        from: `${this.options.fromName} <${this.options.fromEmail}>`,
        ...mail,
      });
    } catch {
      logger.error('external_provider_failure', {
        provider: 'smtp',
        operation,
        reason: 'request_error',
      });
      throw new Error('SMTP email delivery failed');
    }

    if (typeof info !== 'object' || info === null) {
      logger.error('external_provider_failure', {
        provider: 'smtp',
        operation,
        reason: 'invalid_response',
      });
      throw new Error('SMTP returned an invalid response');
    }

    const rejected = (info as { rejected?: unknown }).rejected;

    if (Array.isArray(rejected) && rejected.length > 0) {
      logger.error('external_provider_failure', {
        provider: 'smtp',
        operation,
        reason: 'provider_rejected',
      });
      throw new Error('SMTP email delivery failed');
    }
  }
}
