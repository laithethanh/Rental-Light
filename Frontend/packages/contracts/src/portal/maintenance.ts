import { z } from "zod";

// Mirror of Backend/src/validators/maintenance.validator.ts — update both together.

const positiveId = z.coerce.number().int().positive();

export const createMaintenanceRequestSchema = z.object({
  contractId: positiveId,
  title: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tiêu đề sự cố.")
    .max(255, "Tiêu đề không được vượt quá 255 ký tự."),
  description: z
    .string()
    .trim()
    .max(5000, "Mô tả không được vượt quá 5000 ký tự.")
    .nullable()
    .optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("low"),
  imageMediaIds: z.array(positiveId).max(10).optional(),
});

export const createMaintenanceCommentSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập nội dung.")
    .max(2000, "Nội dung không được vượt quá 2000 ký tự."),
});

export type CreateMaintenanceRequestInput = z.infer<
  typeof createMaintenanceRequestSchema
>;
export type CreateMaintenanceCommentInput = z.infer<
  typeof createMaintenanceCommentSchema
>;
