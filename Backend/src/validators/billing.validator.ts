import { z } from 'zod';
import {
  BILL_DETAIL_ITEM_TYPES,
  BILL_STATUSES,
  METER_READING_TYPES,
} from '../models';
import { MONEY_REGEX } from '../utils/money';
import { getVietnamTimeParts } from '../utils/dateTime';

const positiveId = z.coerce.number().int().positive();

const money = z
  .string()
  .trim()
  .regex(
    MONEY_REGEX,
    'Số tiền phải là số không âm, tối đa 13 chữ số phần nguyên và 2 chữ số thập phân.',
  );

const positiveQuantity = z
  .string()
  .trim()
  .regex(
    /^\d{1,10}(\.\d{1,2})?$/,
    'Số lượng phải là số không âm, tối đa 10 chữ số phần nguyên và 2 chữ số thập phân.',
  );

const meterValue = z
  .string()
  .trim()
  .regex(
    /^\d{1,10}(\.\d{1,2})?$/,
    'Chỉ số phải là số không âm, tối đa 10 chữ số phần nguyên và 2 chữ số thập phân.',
  );

const periodFields = {
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
};

const assertNotFuturePeriod = (
  value: { month?: number; year?: number },
  ctx: z.RefinementCtx,
): void => {
  const now = getVietnamTimeParts(new Date());
  const year = value.year ?? now.year;
  const month = value.month ?? now.month;
  if (year > now.year || (year === now.year && month > now.month)) {
    ctx.addIssue({
      code: 'custom',
      path: ['year'],
      message: 'Không thể tạo hóa đơn hoặc ghi chỉ số cho tháng trong tương lai.',
    });
  }
};

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const optionalDate = z.string().date().nullable().optional();

export const houseParamSchema = z.object({ houseId: positiveId });
export const roomParamSchema = z.object({ roomId: positiveId });
export const billParamSchema = z.object({ billId: positiveId });
export const contractParamSchema = z.object({ contractId: positiveId });

const readingInputSchema = z.object({
  serviceId: positiveId,
  readingType: z.enum(METER_READING_TYPES).optional(),
  oldValue: meterValue,
  newValue: meterValue,
  isMeterReset: z.boolean().optional(),
  imageProofMediaId: positiveId.nullable().optional(),
});

const assertUniqueServices = (
  readings: { serviceId: number; readingType?: string }[],
  ctx: z.RefinementCtx,
): void => {
  const seen = new Set<string>();

  readings.forEach((reading, index) => {
    const key = `${reading.serviceId}:${reading.readingType ?? 'monthly'}`;

    if (seen.has(key)) {
      ctx.addIssue({
        code: 'custom',
        path: ['readings', index, 'serviceId'],
        message: 'Dịch vụ đã xuất hiện trong cùng kỳ ghi chỉ số.',
      });
      return;
    }

    seen.add(key);
  });
};

export const upsertRoomReadingsSchema = z
  .object({
    ...periodFields,
    readings: z.array(readingInputSchema).min(1).max(50),
  })
  .superRefine((value, ctx) => {
    assertNotFuturePeriod(value, ctx);
    assertUniqueServices(value.readings, ctx);
  });

export const bulkReadingsSchema = z
  .object({
    ...periodFields,
    readings: z
      .array(readingInputSchema.extend({ roomId: positiveId }))
      .min(1)
      .max(500),
  })
  .superRefine((value, ctx) => {
    assertNotFuturePeriod(value, ctx);
    const seen = new Set<string>();

    value.readings.forEach((reading, index) => {
      const key = `${reading.roomId}:${reading.serviceId}:${reading.readingType ?? 'monthly'}`;

      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['readings', index, 'roomId'],
          message: 'Phòng/dịch vụ đã xuất hiện trùng trong cùng kỳ ghi chỉ số.',
        });
        return;
      }

      seen.add(key);
    });
  });

export const listReadingsQuerySchema = z
  .object({
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    roomId: positiveId.optional(),
    readingType: z.enum(METER_READING_TYPES).optional(),
  })
  .default({});

export const generateBillsSchema = z
  .object({
    ...periodFields,
    dryRun: z.boolean().optional(),
    contractIds: z.array(positiveId).max(500).optional(),
  })
  .superRefine((value, ctx) => assertNotFuturePeriod(value, ctx));

export const listBillsQuerySchema = z
  .object({
    status: z.enum(BILL_STATUSES).optional(),
    contractId: z.coerce.number().int().positive().optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  });

export const myBillsQuerySchema = z.object({
  status: z.enum(BILL_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateBillSchema = z
  .object({
    otherAmount: money.optional(),
    discountAmount: money.optional(),
    dueDate: z.string().date().optional(),
    note: optionalText(500),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Cần ít nhất một trường để cập nhật.',
  });

export const issueBillsSchema = z.object({
  billIds: z.array(positiveId).min(1).max(200),
});

export const cancelBillSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .default({});

const adhocItemSchema = z
  .object({
    itemType: z.enum(BILL_DETAIL_ITEM_TYPES),
    serviceId: positiveId.nullable().optional(),
    description: z.string().trim().min(1).max(255),
    oldValue: money.nullable().optional(),
    newValue: money.nullable().optional(),
    quantity: positiveQuantity.optional(),
    unit: z.string().trim().max(50).nullable().optional(),
    unitPrice: money,
  })
  .superRefine((value, ctx) => {
    if (value.itemType === 'service' && (value.serviceId === undefined || value.serviceId === null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['serviceId'],
        message: 'Dòng dịch vụ phải có serviceId.',
      });
    }
  });

export const createAdhocBillSchema = z
  .object({
    items: z.array(adhocItemSchema).min(1).max(100),
    periodStart: optionalDate,
    periodEnd: optionalDate,
    month: z.coerce.number().int().min(1).max(12).optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    dueDate: optionalDate,
    note: optionalText(500),
    issue: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.periodStart !== undefined &&
      value.periodStart !== null &&
      value.periodEnd !== undefined &&
      value.periodEnd !== null &&
      value.periodEnd < value.periodStart
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['periodEnd'],
        message: 'Ngày kết thúc phải sau ngày bắt đầu.',
      });
    }
  });

export type UpsertRoomReadingsInput = z.infer<typeof upsertRoomReadingsSchema>;
export type BulkReadingsInput = z.infer<typeof bulkReadingsSchema>;
export type ListReadingsQuery = z.infer<typeof listReadingsQuerySchema>;
export type GenerateBillsInput = z.infer<typeof generateBillsSchema>;
export type ListBillsQuery = z.infer<typeof listBillsQuerySchema>;
export type MyBillsQuery = z.infer<typeof myBillsQuerySchema>;
export type UpdateBillInput = z.infer<typeof updateBillSchema>;
export type IssueBillsInput = z.infer<typeof issueBillsSchema>;
export type CancelBillInput = z.infer<typeof cancelBillSchema>;
export type CreateAdhocBillInput = z.infer<typeof createAdhocBillSchema>;
