import { z } from 'zod';

const regionCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{1,10}$/, 'Mã địa phương không hợp lệ.');

const moneySchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, 'Số tiền không hợp lệ.');

const decimalSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, 'Giá trị không hợp lệ.');

const amenitiesSchema = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const raw = Array.isArray(value) ? value : String(value).split(',');

  return raw.map((item) => Number(String(item).trim()));
}, z.array(z.number().int().positive()).min(1).max(20).optional());

export const publicSearchQuerySchema = z
  .object({
    cursor: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]+$/, 'Cursor không hợp lệ.')
      .max(200)
      .optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    q: z.string().trim().max(200).optional(),
    provinceCode: regionCodeSchema.optional(),
    districtCode: regionCodeSchema.optional(),
    wardCode: regionCodeSchema.optional(),
    minPrice: moneySchema.optional(),
    maxPrice: moneySchema.optional(),
    minArea: decimalSchema.optional(),
    maxArea: decimalSchema.optional(),
    amenities: amenitiesSchema,
  })
  .superRefine((value, context) => {
    if (
      value.minPrice !== undefined &&
      value.maxPrice !== undefined &&
      Number(value.minPrice) > Number(value.maxPrice)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['minPrice'],
        message: 'Giá tối thiểu không được lớn hơn giá tối đa.',
      });
    }

    if (
      value.minArea !== undefined &&
      value.maxArea !== undefined &&
      Number(value.minArea) > Number(value.maxArea)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['minArea'],
        message: 'Diện tích tối thiểu không được lớn hơn diện tích tối đa.',
      });
    }
  });

export const publicHouseSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(255),
});

export const publicRoomIdParamSchema = z.object({
  roomId: z.coerce.number().int().positive(),
});

export type PublicSearchQuery = z.infer<typeof publicSearchQuerySchema>;
