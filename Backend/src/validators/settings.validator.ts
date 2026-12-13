import { z } from 'zod';

export const updateSettingsSchema = z
  .object({
    vatPercent: z.coerce.number().min(0).max(100).optional(),
    subscriptionPricePerRoom: z.coerce.number().min(0).max(1_000_000_000_000).optional(),
    subscriptionGraceDays: z.coerce.number().int().min(0).max(30).optional(),
    subscriptionWarnDaysBefore: z.coerce.number().int().min(0).max(30).optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Cần ít nhất một trường cần cập nhật.',
  });

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
