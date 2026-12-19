import { z } from "zod";
import { PROPERTY_TYPES } from "../public/search";

// Mirror of Backend/src/validators/listing.validator.ts
// (updateListingPackageSchema, updateBoostPriceSchema) — update both together.

export const LISTING_PACKAGE_LIMITS = {
  nameMin: 2,
  nameMax: 100,
  durationDaysMin: 1,
  durationDaysMax: 365,
  sortOrderMin: 0,
  sortOrderMax: 1000,
} as const;

export const LISTING_TIER_VALUES = ["normal", "vip"] as const;

const moneyInputSchema = (requiredMessage: string) =>
  z
    .string()
    .trim()
    .min(1, requiredMessage)
    .regex(/^\d+(\.\d{1,2})?$/, "Số tiền không hợp lệ.");

const integerInputSchema = (
  requiredMessage: string,
  min: number,
  max: number,
  label: string,
) =>
  z
    .string()
    .trim()
    .min(1, requiredMessage)
    .regex(/^\d+$/, `${label} phải là số nguyên không âm.`)
    .refine((value) => {
      const parsed = Number(value);

      return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max;
    }, `${label} phải từ ${min} đến ${max}.`);

export const updateListingPackageFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      LISTING_PACKAGE_LIMITS.nameMin,
      `Tên gói phải có ít nhất ${LISTING_PACKAGE_LIMITS.nameMin} ký tự.`,
    )
    .max(
      LISTING_PACKAGE_LIMITS.nameMax,
      `Tên gói tối đa ${LISTING_PACKAGE_LIMITS.nameMax} ký tự.`,
    ),
  tier: z.enum(LISTING_TIER_VALUES),
  category: z.enum(PROPERTY_TYPES).nullable(),
  durationDays: integerInputSchema(
    "Vui lòng nhập thời hạn.",
    LISTING_PACKAGE_LIMITS.durationDaysMin,
    LISTING_PACKAGE_LIMITS.durationDaysMax,
    "Thời hạn",
  ),
  price: moneyInputSchema("Vui lòng nhập giá gói."),
  isActive: z.boolean(),
  sortOrder: integerInputSchema(
    "Vui lòng nhập thứ tự hiển thị.",
    LISTING_PACKAGE_LIMITS.sortOrderMin,
    LISTING_PACKAGE_LIMITS.sortOrderMax,
    "Thứ tự hiển thị",
  ),
});

export const updateBoostPriceFormSchema = z.object({
  price: moneyInputSchema("Vui lòng nhập giá đẩy tin."),
  durationDays: integerInputSchema(
    "Vui lòng nhập số ngày đẩy tin.",
    LISTING_PACKAGE_LIMITS.durationDaysMin,
    LISTING_PACKAGE_LIMITS.durationDaysMax,
    "Số ngày đẩy tin",
  ),
  isActive: z.boolean(),
});

export type UpdateListingPackageFormValues = z.infer<
  typeof updateListingPackageFormSchema
>;
export type UpdateBoostPriceFormValues = z.infer<
  typeof updateBoostPriceFormSchema
>;
