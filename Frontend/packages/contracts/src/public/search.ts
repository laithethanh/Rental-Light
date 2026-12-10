import { z } from "zod";

// Mirror of Backend/src/validators/public.validator.ts — update both together.

const regionCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{1,10}$/, "Mã địa phương không hợp lệ.");

const moneySchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Số tiền không hợp lệ.");

const decimalSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Giá trị không hợp lệ.");

export const publicSearchQuerySchema = z
  .object({
    cursor: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]+$/, "Cursor không hợp lệ.")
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
    amenities: z
      .array(z.number().int().positive())
      .min(1)
      .max(20)
      .optional(),
  })
  .superRefine((value, context) => {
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
  });

export type PublicSearchQueryInput = z.infer<typeof publicSearchQuerySchema>;
