import { env } from '../../config/env';
import { ConsoleSmsProvider } from './console-sms.provider';
import { DisabledSmsProvider } from './disabled-sms.provider';
import { SpeedSmsProvider } from './speedsms.provider';
import type { SmsProvider } from './sms.types';
import type { OtpPurpose } from '../../models/auth.models';
import { getRuntimeSettings } from '../runtimeSettings.service';

let smsProvider: SmsProvider | undefined;

const createSmsProvider = (): SmsProvider => {
  switch (env.sms.provider) {
    case 'console':
      return new ConsoleSmsProvider();
    case 'disabled':
      return new DisabledSmsProvider();
    case 'speedsms':
      return new SpeedSmsProvider({
        apiUrl: env.sms.speedsms.apiUrl,
        accessToken: env.sms.speedsms.accessToken,
        sender: env.sms.speedsms.sender,
        smsType: env.sms.speedsms.smsType,
        appName: env.appName,
      });
    default:
      throw new Error(`Unsupported SMS provider: ${String(env.sms.provider)}`);
  }
};

const getSmsProvider = (): SmsProvider => {
  smsProvider ??= createSmsProvider();
  return smsProvider;
};

export const sendOtpSms = (
  phone: string,
  code: string,
  ttlSeconds: number,
  purpose: OtpPurpose = 'register',
): Promise<void> =>
  getSmsProvider().sendOtp(
    phone,
    code,
    ttlSeconds,
    purpose,
    getRuntimeSettings().appName,
  );

export const sendNotificationSms = (phone: string, content: string): Promise<void> =>
  getSmsProvider().sendMessage(phone, content);
