import { z } from "zod";

// Mirror of Backend/src/validators/rentalRequest.validator.ts — update both together.

const positiveId = z.coerce.number().int().positive();
const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ.");

export const createRentalRequestSchema = z.object({
  appointmentDate: z
    .string()
    .min(1, "Vui lòng chọn ngày hẹn xem phòng.")
    .refine(
      (value) => !Number.isNaN(Date.parse(value)),
      "Ngày hẹn xem phòng không hợp lệ.",
    ),
  quantityPeople: z.coerce
    .number()
    .int("Số người phải là số nguyên.")
    .min(1, "Cần ít nhất 1 người.")
    .max(20, "Tối đa 20 người."),
  expectedMoveInDate: isoDate.nullable().optional(),
  note: z
    .string()
    .trim()
    .max(2000, "Ghi chú không được vượt quá 2000 ký tự.")
    .nullable()
    .optional(),
});

export const rentalRequestIdSchema = z.object({ requestId: positiveId });

export type CreateRentalRequestInput = z.infer<typeof createRentalRequestSchema>;
