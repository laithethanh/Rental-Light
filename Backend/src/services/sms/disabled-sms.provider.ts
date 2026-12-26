import { appError } from '../../utils/AppError';
import type { SmsProvider } from './sms.types';
import type { OtpPurpose } from '../../models/auth.models';

export class DisabledSmsProvider implements SmsProvider {
  async sendOtp(
    _phone: string,
    _code: string,
    _ttlSeconds: number,
    _purpose: OtpPurpose = 'register',
  ): Promise<void> {
    throw appError('OTP_CHANNEL_UNAVAILABLE');
  }

  async sendMessage(_phone: string, _content: string): Promise<void> {
    return Promise.resolve();
  }
}
