import { z } from "zod";

// Mirror of Backend/src/validators/public.validator.ts — update both together.

const regionNameSchema = z
  .string()
  .trim()
  .min(1, "Tên địa phương không hợp lệ.")
  .max(100, "Tên địa phương không hợp lệ.");

const moneySchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Số tiền không hợp lệ.");

const decimalSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Giá trị không hợp lệ.");

export const PROPERTY_TYPES = [
  "phong_tro",
  "o_ghep",
  "nha_nguyen_can",
  "can_ho_chung_cu",
  "can_ho_mini",
  "can_ho_dich_vu",
] as const;

const rangeRefine = (
  value: { minPrice?: string; maxPrice?: string; minArea?: string; maxArea?: string },
  context: z.RefinementCtx,
) => {
  if (
    value.minPrice !== undefined &&
    value.maxPrice !== undefined &&
    Number(value.minPrice) > Number(value.maxPrice)
  ) {
    context.addIssue({
      code: "custom",
      path: ["minPrice"],
      message: "Giá tối thiểu không được lớn hơn giá tối đa.",
    });
  }

  if (
    value.minArea !== undefined &&
    value.maxArea !== undefined &&
    Number(value.minArea) > Number(value.maxArea)
  ) {
    context.addIssue({
      code: "custom",
      path: ["minArea"],
      message: "Diện tích tối thiểu không được lớn hơn diện tích tối đa.",
    });
  }
};

export const publicSearchQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
    propertyType: z.enum(PROPERTY_TYPES).optional(),
    q: z.string().trim().max(200).optional(),
    provinceName: regionNameSchema.optional(),
    wardName: regionNameSchema.optional(),
    minPrice: moneySchema.optional(),
    maxPrice: moneySchema.optional(),
    minArea: decimalSchema.optional(),
    maxArea: decimalSchema.optional(),
    amenities: z
      .array(z.number().int().positive())
      .min(1)
      .max(20)
      .optional(),
  })
  .superRefine(rangeRefine);

export const publicListingSearchQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    sort: z
      .enum(["newest", "price_asc", "price_desc", "vip"])
      .default("newest"),
    tier: z.enum(["normal", "vip"]).optional(),
    excludeExpired: z.coerce.boolean().optional(),
    category: z.enum(PROPERTY_TYPES).optional(),
    q: z.string().trim().max(200).optional(),
    provinceName: regionNameSchema.optional(),
    wardName: regionNameSchema.optional(),
    minPrice: moneySchema.optional(),
    maxPrice: moneySchema.optional(),
    minArea: decimalSchema.optional(),
    maxArea: decimalSchema.optional(),
    amenities: z
      .array(z.number().int().positive())
      .min(1)
      .max(30)
      .optional(),
  })
  .superRefine(rangeRefine);

export type PublicSearchQueryInput = z.infer<typeof publicSearchQuerySchema>;
export type PublicListingSearchQueryInput = z.infer<
  typeof publicListingSearchQuerySchema
>;
