import { z } from "zod";

// Mirror of Backend/src/validators/settings.validator.ts — update both together.

export const SETTINGS_LIMITS = {
  vatPercentMin: 0,
  vatPercentMax: 100,
  subscriptionPricePerRoomMin: 0,
  subscriptionPricePerRoomMax: 1_000_000_000_000,
  subscriptionDaysMin: 0,
  subscriptionDaysMax: 30,
} as const;

const vatPercentFormSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập thuế suất VAT.")
  .refine(
    (value) => /^\d+(?:[.,]\d{1,2})?$/.test(value),
    "VAT phải là số không âm, tối đa 2 chữ số thập phân.",
  )
  .refine((value) => {
    const parsed = Number(value.replace(",", "."));

    return (
      Number.isFinite(parsed) &&
      parsed >= SETTINGS_LIMITS.vatPercentMin &&
      parsed <= SETTINGS_LIMITS.vatPercentMax
    );
  }, "VAT phải từ 0 đến 100.");

const pricePerRoomFormSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập phí quản lý mỗi phòng.")
  .regex(/^\d+$/, "Phí quản lý phải là số nguyên không âm.")
  .refine((value) => {
    const parsed = Number(value);

    return (
      Number.isSafeInteger(parsed) &&
      parsed >= SETTINGS_LIMITS.subscriptionPricePerRoomMin &&
      parsed <= SETTINGS_LIMITS.subscriptionPricePerRoomMax
    );
  }, "Phí quản lý phải từ 0 đến 1.000.000.000.000.");

const daysFormSchema = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Vui lòng nhập ${label}.`)
    .regex(/^\d+$/, `${label} phải là số nguyên không âm.`)
    .refine((value) => {
      const parsed = Number(value);

      return (
        Number.isSafeInteger(parsed) &&
        parsed >= SETTINGS_LIMITS.subscriptionDaysMin &&
        parsed <= SETTINGS_LIMITS.subscriptionDaysMax
      );
    }, `${label} phải từ 0 đến 30.`);

export const settingsFormSchema = z.object({
  vatPercent: vatPercentFormSchema,
  subscriptionPricePerRoom: pricePerRoomFormSchema,
  subscriptionGraceDays: daysFormSchema("số ngày ân hạn"),
  subscriptionWarnDaysBefore: daysFormSchema("số ngày cảnh báo"),
});

export type SettingsFormValues = z.infer<typeof settingsFormSchema>;
