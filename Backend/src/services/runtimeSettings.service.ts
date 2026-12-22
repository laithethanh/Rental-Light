import { env } from '../config/env';
import {
  AppSetting,
  type PlatformPaymentProvider,
} from '../models';
import { VIETNAM_TIME_ZONE } from '../utils/dateTime';

export interface RuntimeSettings {
  appName: string;
  currency: string;
  timeZone: string;
  paymentProvider: PlatformPaymentProvider;
}

const fallbackSettings = (): RuntimeSettings => ({
  appName: env.appName,
  currency: 'VND',
  timeZone: VIETNAM_TIME_ZONE,
  paymentProvider: 'vnpay',
});

let currentSettings: RuntimeSettings = fallbackSettings();

export const getRuntimeSettings = (): RuntimeSettings => currentSettings;

export const applyRuntimeSettings = (row: {
  appName?: string;
  currency?: string;
  timeZone?: string;
  paymentProvider?: PlatformPaymentProvider;
}): void => {
  currentSettings = {
    appName: row.appName ?? currentSettings.appName,
    currency: row.currency ?? currentSettings.currency,
    timeZone: row.timeZone ?? currentSettings.timeZone,
    paymentProvider: row.paymentProvider ?? currentSettings.paymentProvider,
  };
};

export const loadRuntimeSettings = async (): Promise<RuntimeSettings> => {
  try {
    const row = (await AppSetting.findByPk(1, {
      attributes: ['appName', 'currency', 'timeZone', 'paymentProvider'],
    })) as {
      appName?: string;
      currency?: string;
      timeZone?: string;
      paymentProvider?: PlatformPaymentProvider;
    } | null;

    if (row !== null) {
      applyRuntimeSettings(row);
    }
  } catch {
    // Keep the last known settings (or env fallbacks) if the table is unavailable.
  }

  return currentSettings;
};

export const invalidateRuntimeSettings = (): void => {
  currentSettings = fallbackSettings();
};
