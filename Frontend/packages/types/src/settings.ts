export interface PublicAppSettings {
  appName: string;
  logoUrl: string | null;
  supportPhone: string | null;
  supportEmail: string | null;
  currency: string;
  timeZone: string;
  paymentProvider: "vnpay";
}

export interface AppSettings {
  appName: string;
  logoMediaId: number | null;
  supportPhone: string | null;
  supportEmail: string | null;
  currency: string;
  timeZone: string;
  defaultCommissionPercent: string;
  depositHoldHours: number;
  lateFeePercent: string;
  lateFeeGraceDays: number;
  vatPercent: string;
  subscriptionPricePerRoom: string;
  subscriptionGraceDays: number;
  subscriptionWarnDaysBefore: number;
  paymentProvider: "vnpay";
  updatedAt: string;
}

export interface UpdateAppSettingsInput {
  appName?: string;
  logoMediaId?: number | null;
  supportPhone?: string | null;
  supportEmail?: string | null;
  currency?: string;
  timeZone?: string;
  defaultCommissionPercent?: number;
  depositHoldHours?: number;
  lateFeePercent?: number;
  lateFeeGraceDays?: number;
  vatPercent?: number;
  subscriptionPricePerRoom?: number;
  subscriptionGraceDays?: number;
  subscriptionWarnDaysBefore?: number;
  paymentProvider?: "vnpay";
}

export interface UpdateAppSettingsResult {
  settings: AppSettings;
  synced: number | null;
}
