import { z } from "zod";
import { PROPERTY_TYPES } from "./search";

// Mirror of Backend/src/validators/listing.validator.ts — update both together.

const moneyField = (message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, message);

export const createListingFormSchema = z.object({
  category: z.enum(PROPERTY_TYPES),
  title: z
    .string()
    .trim()
    .min(10, "Tiêu đề cần ít nhất 10 ký tự.")
    .max(255, "Tiêu đề không được vượt quá 255 ký tự."),
  description: z
    .string()
    .trim()
    .min(20, "Mô tả cần ít nhất 20 ký tự.")
    .max(20000, "Mô tả không được vượt quá 20000 ký tự."),
  price: moneyField("Nhập giá thuê hợp lệ.").refine(
    (value) => Number(value) > 0,
    "Giá thuê phải lớn hơn 0.",
  ),
  depositAmount: moneyField("Tiền cọc không hợp lệ.").optional(),
  area: z
    .string()
    .trim()
    .min(1, "Nhập diện tích.")
    .regex(/^\d+(\.\d{1,2})?$/, "Diện tích không hợp lệ.")
    .refine((value) => Number(value) > 0, "Diện tích phải lớn hơn 0."),
  address: z
    .string()
    .trim()
    .min(3, "Nhập địa chỉ cụ thể.")
    .max(255, "Địa chỉ không được vượt quá 255 ký tự."),
  provinceName: z
    .string()
    .trim()
    .min(1, "Chọn tỉnh/thành phố.")
    .max(100, "Tỉnh/thành phố không hợp lệ."),
  wardName: z
    .string()
    .trim()
    .max(100, "Phường/xã không được vượt quá 100 ký tự.")
    .optional(),
  contactName: z
    .string()
    .trim()
    .min(2, "Nhập tên người liên hệ.")
    .max(100, "Tên người liên hệ không được vượt quá 100 ký tự."),
  contactPhone: z
    .string()
    .trim()
    .regex(/^\+?\d{9,15}$/, "Số điện thoại không hợp lệ."),
  houseId: z.number().int().positive().optional(),
  roomId: z.number().int().positive().optional(),
  mediaIds: z.array(z.number().int().positive()).max(30).optional(),
});

export type CreateListingFormValues = z.infer<typeof createListingFormSchema>;
