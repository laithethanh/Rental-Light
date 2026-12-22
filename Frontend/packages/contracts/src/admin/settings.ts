import { z } from "zod";

// Mirror of Backend/src/validators/settings.validator.ts — update both together.

export const SETTINGS_LIMITS = {
  appNameMax: 100,
  supportPhoneMax: 20,
  supportEmailMax: 100,
  currencyLength: 3,
  timeZoneMax: 50,
  commissionPercentMin: 0,
  commissionPercentMax: 100,
  depositHoldHoursMin: 1,
  depositHoldHoursMax: 8760,
  lateFeePercentMin: 0,
  lateFeePercentMax: 100,
  lateFeeGraceDaysMin: 0,
  lateFeeGraceDaysMax: 30,
  vatPercentMin: 0,
  vatPercentMax: 100,
  subscriptionPricePerRoomMin: 0,
  subscriptionPricePerRoomMax: 1_000_000_000_000,
  subscriptionDaysMin: 0,
  subscriptionDaysMax: 30,
} as const;

const percentFormSchema = (
  label: string,
  min: number,
  max: number,
  rangeLabel: string,
) =>
  z
    .string()
    .trim()
    .min(1, `Vui lòng nhập ${label}.`)
    .refine(
      (value) => /^\d+(?:[.,]\d{1,2})?$/.test(value),
      `${label} phải là số không âm, tối đa 2 chữ số thập phân.`,
    )
    .refine((value) => {
      const parsed = Number(value.replace(",", "."));

      return Number.isFinite(parsed) && parsed >= min && parsed <= max;
    }, `${label} phải từ ${rangeLabel}.`);

const integerFormSchema = (
  label: string,
  min: number,
  max: number,
  rangeLabel: string,
) =>
  z
    .string()
    .trim()
    .min(1, `Vui lòng nhập ${label}.`)
    .regex(/^\d+$/, `${label} phải là số nguyên không âm.`)
    .refine((value) => {
      const parsed = Number(value);

      return (
        Number.isSafeInteger(parsed) && parsed >= min && parsed <= max
      );
    }, `${label} phải từ ${rangeLabel}.`);

const isValidTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

export const settingsFormSchema = z.object({
  appName: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên nền tảng.")
    .max(
      SETTINGS_LIMITS.appNameMax,
      `Tên nền tảng tối đa ${SETTINGS_LIMITS.appNameMax} ký tự.`,
    ),
  logoMediaId: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^\d+$/.test(value),
      "ID file logo phải là số nguyên dương.",
    )
    .refine(
      (value) => value === "" || Number(value) > 0,
      "ID file logo phải lớn hơn 0.",
    ),
  supportPhone: z
    .string()
    .trim()
    .max(
      SETTINGS_LIMITS.supportPhoneMax,
      `Số điện thoại hỗ trợ tối đa ${SETTINGS_LIMITS.supportPhoneMax} ký tự.`,
    ),
  supportEmail: z
    .string()
    .trim()
    .max(
      SETTINGS_LIMITS.supportEmailMax,
      `Email hỗ trợ tối đa ${SETTINGS_LIMITS.supportEmailMax} ký tự.`,
    )
    .refine(
      (value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      "Email hỗ trợ không hợp lệ.",
    ),
  currency: z
    .string()
    .trim()
    .length(
      SETTINGS_LIMITS.currencyLength,
      "Mã tiền tệ phải gồm 3 chữ cái.",
    )
    .regex(/^[A-Za-z]{3}$/, "Mã tiền tệ phải gồm 3 chữ cái."),
  timeZone: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập múi giờ.")
    .max(
      SETTINGS_LIMITS.timeZoneMax,
      `Múi giờ tối đa ${SETTINGS_LIMITS.timeZoneMax} ký tự.`,
    )
    .refine(isValidTimeZone, "Múi giờ không hợp lệ."),
  defaultCommissionPercent: percentFormSchema(
    "hoa hồng mặc định",
    SETTINGS_LIMITS.commissionPercentMin,
    SETTINGS_LIMITS.commissionPercentMax,
    "0 đến 100",
  ),
  depositHoldHours: integerFormSchema(
    "thời gian giữ chỗ",
    SETTINGS_LIMITS.depositHoldHoursMin,
    SETTINGS_LIMITS.depositHoldHoursMax,
    "1 đến 8760",
  ),
  lateFeePercent: percentFormSchema(
    "phí trễ hạn",
    SETTINGS_LIMITS.lateFeePercentMin,
    SETTINGS_LIMITS.lateFeePercentMax,
    "0 đến 100",
  ),
  lateFeeGraceDays: integerFormSchema(
    "số ngày miễn phí trễ hạn",
    SETTINGS_LIMITS.lateFeeGraceDaysMin,
    SETTINGS_LIMITS.lateFeeGraceDaysMax,
    "0 đến 30",
  ),
  vatPercent: percentFormSchema(
    "thuế suất VAT",
    SETTINGS_LIMITS.vatPercentMin,
    SETTINGS_LIMITS.vatPercentMax,
    "0 đến 100",
  ),
  subscriptionPricePerRoom: z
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
    }, "Phí quản lý phải từ 0 đến 1.000.000.000.000."),
  subscriptionGraceDays: integerFormSchema(
    "số ngày ân hạn",
    SETTINGS_LIMITS.subscriptionDaysMin,
    SETTINGS_LIMITS.subscriptionDaysMax,
    "0 đến 30",
  ),
  subscriptionWarnDaysBefore: integerFormSchema(
    "số ngày cảnh báo",
    SETTINGS_LIMITS.subscriptionDaysMin,
    SETTINGS_LIMITS.subscriptionDaysMax,
    "0 đến 30",
  ),
});

export type SettingsFormValues = z.infer<typeof settingsFormSchema>;
