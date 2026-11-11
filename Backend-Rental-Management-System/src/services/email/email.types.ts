export interface EmailProvider {
  sendOtp(to: string, code: string, ttlSeconds: number): Promise<void>;
}
