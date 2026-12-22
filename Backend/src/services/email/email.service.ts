import { env } from '../../config/env';
import { ConsoleEmailProvider } from './console-email.provider';
import { ResendEmailProvider } from './resend-email.provider';
import { SmtpEmailProvider } from './smtp-email.provider';
import type { EmailProvider } from './email.types';
import type { OtpPurpose } from '../../models/auth.models';
import { getRuntimeSettings } from '../runtimeSettings.service';

let emailProvider: EmailProvider | undefined;

const createEmailProvider = (): EmailProvider => {
  switch (env.email.provider) {
    case 'console':
      return new ConsoleEmailProvider();
    case 'resend':
      return new ResendEmailProvider({
        apiKey: env.email.resend.apiKey,
        fromName: env.email.fromName,
        fromEmail: env.email.fromEmail,
        appName: env.appName,
      });
    case 'smtp':
      return new SmtpEmailProvider({
        host: env.email.smtp.host,
        port: env.email.smtp.port,
        secure: env.email.smtp.secure,
        user: env.email.smtp.user,
        pass: env.email.smtp.pass,
        fromName: env.email.fromName,
        fromEmail: env.email.fromEmail,
        appName: env.appName,
      });
    default:
      throw new Error(`Unsupported email provider: ${String(env.email.provider)}`);
  }
};

const getEmailProvider = (): EmailProvider => {
  emailProvider ??= createEmailProvider();
  return emailProvider;
};

export const sendOtpEmail = (
  to: string,
  code: string,
  ttlSeconds: number,
  purpose: OtpPurpose = 'register',
): Promise<void> =>
  getEmailProvider().sendOtp(
    to,
    code,
    ttlSeconds,
    purpose,
    getRuntimeSettings().appName,
  );

export const sendNotificationEmail = (
  to: string,
  subject: string,
  text: string,
): Promise<void> => getEmailProvider().sendMessage(to, subject, text);
