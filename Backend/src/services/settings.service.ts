import {
  AppSetting,
  type AppSettingAttributes,
  type AppSettingCreationAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';
import { appError } from '../utils/AppError';
import { formatMoney } from '../utils/money';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { bumpPublicCatalogCache } from './publicCatalogCache.service';
import { applyRuntimeSettings } from './runtimeSettings.service';
import type { RequestContext } from './session.service';
import { syncSubscriptions } from './subscription.service';

const SETTINGS_ID = 1;

type SettingInstance = ModelInstance<AppSettingAttributes, AppSettingCreationAttributes>;

const serializeSettings = (row: AppSettingAttributes) => ({
  appName: row.appName,
  logoMediaId: row.logoMediaId,
  supportPhone: row.supportPhone,
  supportEmail: row.supportEmail,
  currency: row.currency,
  timeZone: row.timeZone,
  defaultCommissionPercent: formatMoney(row.defaultCommissionPercent),
  depositHoldHours: row.depositHoldHours,
  lateFeePercent: formatMoney(row.lateFeePercent),
  lateFeeGraceDays: row.lateFeeGraceDays,
  vatPercent: formatMoney(row.vatPercent),
  subscriptionPricePerRoom: formatMoney(row.subscriptionPricePerRoom),
  subscriptionGraceDays: row.subscriptionGraceDays,
  subscriptionWarnDaysBefore: row.subscriptionWarnDaysBefore,
  paymentProvider: row.paymentProvider,
  updatedAt: row.updatedAt,
});

const loadRow = async (): Promise<SettingInstance> => {
  const row = (await AppSetting.findByPk(SETTINGS_ID)) as SettingInstance | null;

  if (row === null) throw appError('NOT_FOUND');

  return row;
};

export const getSettings = async () => serializeSettings(await loadRow());

type SettingsChanges = Partial<{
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
  paymentProvider: 'vnpay';
}>;

const normalizeNullableText = (value: string | null): string | null => {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

export const updateSettings = async (input: {
  adminId: number;
  values: {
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
    paymentProvider?: 'vnpay';
  };
  context?: RequestContext;
}) => {
  const result = await withTransactionRetry(async (transaction) => {
    const row = (await AppSetting.findByPk(SETTINGS_ID, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as SettingInstance | null;

    if (row === null) throw appError('NOT_FOUND');

    const changes: SettingsChanges = {};

    if (input.values.appName !== undefined) {
      changes.appName = input.values.appName.trim();
    }
    if (input.values.logoMediaId !== undefined) {
      changes.logoMediaId = input.values.logoMediaId;
    }
    if (input.values.supportPhone !== undefined) {
      changes.supportPhone = normalizeNullableText(input.values.supportPhone);
    }
    if (input.values.supportEmail !== undefined) {
      changes.supportEmail = normalizeNullableText(input.values.supportEmail);
    }
    if (input.values.currency !== undefined) {
      changes.currency = input.values.currency.trim().toUpperCase();
    }
    if (input.values.timeZone !== undefined) {
      changes.timeZone = input.values.timeZone.trim();
    }
    if (input.values.defaultCommissionPercent !== undefined) {
      changes.defaultCommissionPercent = formatMoney(
        input.values.defaultCommissionPercent,
      );
    }
    if (input.values.depositHoldHours !== undefined) {
      changes.depositHoldHours = input.values.depositHoldHours;
    }
    if (input.values.lateFeePercent !== undefined) {
      changes.lateFeePercent = formatMoney(input.values.lateFeePercent);
    }
    if (input.values.lateFeeGraceDays !== undefined) {
      changes.lateFeeGraceDays = input.values.lateFeeGraceDays;
    }
    if (input.values.vatPercent !== undefined) {
      changes.vatPercent = formatMoney(input.values.vatPercent);
    }
    if (input.values.subscriptionPricePerRoom !== undefined) {
      changes.subscriptionPricePerRoom = formatMoney(
        input.values.subscriptionPricePerRoom,
      );
    }
    if (input.values.subscriptionGraceDays !== undefined) {
      changes.subscriptionGraceDays = input.values.subscriptionGraceDays;
    }
    if (input.values.subscriptionWarnDaysBefore !== undefined) {
      changes.subscriptionWarnDaysBefore = input.values.subscriptionWarnDaysBefore;
    }
    if (input.values.paymentProvider !== undefined) {
      changes.paymentProvider = input.values.paymentProvider;
    }

    if (Object.keys(changes).length === 0) {
      return { row, changed: false, subscriptionChanged: false };
    }

    const oldData = Object.fromEntries(
      Object.keys(changes).map((key) => [
        key,
        (row as unknown as Record<string, unknown>)[key],
      ]),
    );

    await row.update(changes, { transaction });

    await recordActivity(
      {
        userId: input.adminId,
        actionType: 'system.settings.updated',
        entityType: 'app_settings',
        entityId: SETTINGS_ID,
        description: 'Cập nhật cấu hình hệ thống.',
        oldData,
        newData: changes,
        context: input.context,
      },
      { transaction },
    );

    const subscriptionChanged =
      changes.subscriptionPricePerRoom !== undefined ||
      changes.subscriptionGraceDays !== undefined ||
      changes.subscriptionWarnDaysBefore !== undefined;

    return { row, changed: true, subscriptionChanged };
  });

  if (!result.changed) {
    return { settings: serializeSettings(result.row), synced: null as number | null };
  }

  applyRuntimeSettings(result.row);
  await bumpPublicCatalogCache();

  let synced: number | null = null;

  if (result.subscriptionChanged) {
    const syncResult = await syncSubscriptions().catch(() => null);
    synced = syncResult?.synced ?? null;
  }

  return { settings: serializeSettings(result.row), synced };
};
