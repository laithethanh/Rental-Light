import { z } from 'zod';
import { RENTAL_REQUEST_STATUSES } from '../models';

const positiveId = z.coerce.number().int().positive();
const cursor = z.string().trim().min(1).max(512);

export const roomRentalRequestParamSchema = z.object({ roomId: positiveId });
export const rentalRequestIdParamSchema = z.object({ requestId: positiveId });
export const houseRentalRequestParamSchema = z.object({ houseId: positiveId });

export const createRentalRequestSchema = z.object({
  appointmentDate: z.coerce.date(),
  quantityPeople: z.coerce.number().int().min(1).max(20),
  expectedMoveInDate: z.string().date().nullable().optional(),
  note: z.string().trim().max(2000).nullable().optional(),
});

export const rejectRentalRequestSchema = z.object({
  rejectReason: z.string().trim().min(1).max(500),
});

const listQueryBase = {
  cursor: cursor.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(RENTAL_REQUEST_STATUSES).optional(),
};

export const listMyRentalRequestsQuerySchema = z.object(listQueryBase);

export const listHouseRentalRequestsQuerySchema = z.object({
  ...listQueryBase,
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
