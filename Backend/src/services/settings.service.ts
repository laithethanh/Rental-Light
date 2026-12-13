import { sequelize } from '../config/database';
import {
  AppSetting,
  type AppSettingAttributes,
  type AppSettingCreationAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';
import { appError } from '../utils/AppError';
import { formatMoney } from '../utils/money';
import { recordActivity } from './activityLog.service';
import type { RequestContext } from './session.service';
import { syncSubscriptions } from './subscription.service';

const SETTINGS_ID = 1;

type SettingInstance = ModelInstance<AppSettingAttributes, AppSettingCreationAttributes>;

const serializeSettings = (row: AppSettingAttributes) => ({
  vatPercent: formatMoney(row.vatPercent),
  subscriptionPricePerRoom: formatMoney(row.subscriptionPricePerRoom),
  subscriptionGraceDays: row.subscriptionGraceDays,
  subscriptionWarnDaysBefore: row.subscriptionWarnDaysBefore,
  updatedAt: row.updatedAt,
});

const loadRow = async (): Promise<SettingInstance> => {
  const row = (await AppSetting.findByPk(SETTINGS_ID)) as SettingInstance | null;

  if (row === null) throw appError('NOT_FOUND');

  return row;
};

export const getSettings = async () => serializeSettings(await loadRow());

export const updateSettings = async (input: {
  adminId: number;
  values: {
    vatPercent?: number;
    subscriptionPricePerRoom?: number;
    subscriptionGraceDays?: number;
    subscriptionWarnDaysBefore?: number;
  };
  context?: RequestContext;
}) => {
  const row = await loadRow();

  const changes: Partial<{
    vatPercent: string;
    subscriptionPricePerRoom: string;
    subscriptionGraceDays: number;
    subscriptionWarnDaysBefore: number;
  }> = {};

  if (input.values.vatPercent !== undefined) {
    changes.vatPercent = formatMoney(input.values.vatPercent);
  }
  if (input.values.subscriptionPricePerRoom !== undefined) {
    changes.subscriptionPricePerRoom = formatMoney(input.values.subscriptionPricePerRoom);
  }
  if (input.values.subscriptionGraceDays !== undefined) {
    changes.subscriptionGraceDays = input.values.subscriptionGraceDays;
  }
  if (input.values.subscriptionWarnDaysBefore !== undefined) {
    changes.subscriptionWarnDaysBefore = input.values.subscriptionWarnDaysBefore;
  }

  if (Object.keys(changes).length === 0) {
    return { settings: serializeSettings(row), synced: null as number | null };
  }

  const oldData = Object.fromEntries(
    Object.keys(changes).map((key) => [
      key,
      (row as unknown as Record<string, unknown>)[key],
    ]),
  );

  await sequelize.transaction(async (transaction) => {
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
  });

  const subscriptionChanged =
    changes.subscriptionPricePerRoom !== undefined ||
    changes.subscriptionGraceDays !== undefined ||
    changes.subscriptionWarnDaysBefore !== undefined;

  let synced: number | null = null;

  if (subscriptionChanged) {
    const result = await syncSubscriptions().catch(() => null);
    synced = result?.synced ?? null;
  }

  return { settings: serializeSettings(row), synced };
};
