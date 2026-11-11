export interface SmsProvider {
  sendOtp(phone: string, code: string, ttlSeconds: number): Promise<void>;
}
