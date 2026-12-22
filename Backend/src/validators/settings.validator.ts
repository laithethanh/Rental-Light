import { z } from 'zod';

export const PLATFORM_PAYMENT_PROVIDER_VALUES = ['vnpay'] as const;

const isValidTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

export const updateSettingsSchema = z
  .object({
    appName: z.string().trim().min(1).max(100).optional(),
    logoMediaId: z.number().int().positive().nullable().optional(),
    supportPhone: z.string().trim().max(20).nullable().optional(),
    supportEmail: z.string().trim().email().max(100).nullable().optional(),
    currency: z
      .string()
      .trim()
      .length(3)
      .transform((value) => value.toUpperCase())
      .refine((value) => /^[A-Z]{3}$/.test(value), {
        message: 'Mã tiền tệ phải gồm 3 chữ cái theo ISO 4217.',
      })
      .optional(),
    timeZone: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .refine(isValidTimeZone, {
        message: 'Múi giờ không hợp lệ.',
      })
      .optional(),
    defaultCommissionPercent: z.number().min(0).max(100).optional(),
    depositHoldHours: z.number().int().min(1).max(8760).optional(),
    lateFeePercent: z.number().min(0).max(100).optional(),
    lateFeeGraceDays: z.number().int().min(0).max(30).optional(),
    vatPercent: z.number().min(0).max(100).optional(),
    subscriptionPricePerRoom: z.number().min(0).max(1_000_000_000_000).optional(),
    subscriptionGraceDays: z.number().int().min(0).max(30).optional(),
    subscriptionWarnDaysBefore: z.number().int().min(0).max(30).optional(),
    paymentProvider: z.enum(PLATFORM_PAYMENT_PROVIDER_VALUES).optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Cần ít nhất một trường cần cập nhật.',
  });

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
