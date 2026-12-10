import { z } from "zod";

// Mirror of Backend/src/validators/moveOut.validator.ts — update both together.

export const createMoveOutRequestSchema = z.object({
  expectedMoveOutDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ."),
  reason: z
    .string()
    .trim()
    .max(500, "Lý do không được vượt quá 500 ký tự.")
    .nullable()
    .optional(),
});

export type CreateMoveOutRequestInput = z.infer<
  typeof createMoveOutRequestSchema
>;
