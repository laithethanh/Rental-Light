import { Resend } from 'resend';
import type { EmailProvider } from './email.types';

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

  async sendOtp(to: string, code: string, ttlSeconds: number): Promise<void> {
    const ttlMinutes = Math.ceil(ttlSeconds / 60);
    const subject = `Mã OTP đăng ký ${this.options.appName}`;
    const text = `Ma OTP dang ky ${this.options.appName} la ${code}. Ma co hieu luc ${ttlMinutes} phut. Khong chia se ma nay voi bat ky ai.`;
    const html = `
      <div style="margin:0;padding:24px 12px;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
        <div style="max-width:520px;margin:0 auto;padding:32px;background:#ffffff;border-radius:12px;">
          <h1 style="margin:0 0 16px;font-size:22px;line-height:30px;">Xác thực đăng ký</h1>
          <p style="margin:0 0 16px;font-size:15px;line-height:24px;">
            Mã OTP của bạn tại <strong>${this.options.appName}</strong> là:
          </p>
          <p style="margin:0 0 16px;font-size:32px;line-height:40px;font-weight:700;letter-spacing:8px;color:#2563eb;">
            ${code}
          </p>
          <p style="margin:0 0 8px;font-size:14px;line-height:22px;">
            Mã có hiệu lực trong ${ttlMinutes} phút.
          </p>
          <p style="margin:0;font-size:14px;line-height:22px;color:#6b7280;">
            Không chia sẻ mã này với bất kỳ ai.
          </p>
        </div>
      </div>
    `;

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
      throw new Error('Resend email delivery failed');
    }

    if (typeof response !== 'object' || response === null) {
      throw new Error('Resend returned an invalid response');
    }

    const payload = response as {
      data?: unknown;
      error?: unknown;
    };

    if (payload.error !== null && payload.error !== undefined) {
      throw new Error('Resend email delivery failed');
    }

    if (typeof payload.data !== 'object' || payload.data === null) {
      throw new Error('Resend returned an invalid response');
    }

    const data = payload.data as { id?: unknown };

    if (typeof data.id !== 'string' || data.id === '') {
      throw new Error('Resend returned an invalid response');
    }
  }
}
