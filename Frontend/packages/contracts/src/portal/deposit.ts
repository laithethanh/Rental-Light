import { z } from "zod";

// Mirror of Backend/src/validators/deposit.validator.ts — update both together.

const positiveId = z.coerce.number().int().positive();

export const createRoomDepositSchema = z
  .object({
    rentalRequestId: positiveId.nullable().optional(),
  })
  .default({});

export const createHouseDepositSchema = z.object({
  roomId: positiveId,
  phone: z
    .string()
    .trim()
    .min(9, "Số điện thoại không hợp lệ.")
    .max(20, "Số điện thoại không hợp lệ."),
  rentalRequestId: positiveId.nullable().optional(),
});

export type CreateRoomDepositInput = z.infer<typeof createRoomDepositSchema>;
export type CreateHouseDepositInput = z.infer<typeof createHouseDepositSchema>;
