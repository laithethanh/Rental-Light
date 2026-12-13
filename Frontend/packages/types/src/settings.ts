export interface AppSettings {
  vatPercent: string;
  subscriptionPricePerRoom: string;
  subscriptionGraceDays: number;
  subscriptionWarnDaysBefore: number;
  updatedAt: string;
}

export interface UpdateAppSettingsInput {
  vatPercent?: number;
  subscriptionPricePerRoom?: number;
  subscriptionGraceDays?: number;
  subscriptionWarnDaysBefore?: number;
}

export interface UpdateAppSettingsResult {
  settings: AppSettings;
  synced: number | null;
}
