import { z } from 'zod';

const positiveId = z.coerce.number().int().positive();
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const contractMoveOutParamSchema = z.object({ contractId: positiveId });
export const moveOutRequestParamSchema = z.object({ requestId: positiveId });

export const createMoveOutRequestSchema = z.object({
  expectedMoveOutDate: z.string().date(),
  reason: optionalText(500),
});

export const rejectMoveOutRequestSchema = z.object({
  rejectReason: z.string().trim().min(1).max(500),
});

export type CreateMoveOutRequestInput = z.infer<typeof createMoveOutRequestSchema>;
export type RejectMoveOutRequestInput = z.infer<typeof rejectMoveOutRequestSchema>;
