import { z } from 'zod';
import {
  BILL_STATUSES,
  CONTRACT_STATUSES,
  DEPOSIT_STATUSES,
  MAINTENANCE_PRIORITIES,
  MAINTENANCE_STATUSES,
  PAYMENT_STATUSES,
  SETTLEMENT_STATUSES,
} from '../models';

const positiveId = z.coerce.number().int().positive();
const page = z.coerce.number().int().min(1).default(1);
const limit = z.coerce.number().int().min(1).max(100).default(20);

export const adminPaymentParamSchema = z.object({ paymentId: positiveId });
export const adminContractParamSchema = z.object({ contractId: positiveId });
export const adminDepositParamSchema = z.object({ depositId: positiveId });
export const adminSettlementParamSchema = z.object({ settlementId: positiveId });
export const adminMaintenanceParamSchema = z.object({ requestId: positiveId });
export const adminBillParamSchema = z.object({ billId: positiveId });

export const listAdminPaymentsQuerySchema = z.object({
  status: z.enum(PAYMENT_STATUSES).optional(),
  houseId: positiveId.optional(),
  landlordId: positiveId.optional(),
  page,
  limit,
});

export const listAdminContractsQuerySchema = z.object({
  status: z.enum(CONTRACT_STATUSES).optional(),
  houseId: positiveId.optional(),
  page,
  limit,
});

export const listAdminDepositsQuerySchema = z.object({
  status: z.enum(DEPOSIT_STATUSES).optional(),
  houseId: positiveId.optional(),
  page,
  limit,
});

export const listAdminSettlementsQuerySchema = z.object({
  status: z.enum(SETTLEMENT_STATUSES).optional(),
  houseId: positiveId.optional(),
  page,
  limit,
});

export const listAdminMaintenanceQuerySchema = z.object({
  status: z.enum(MAINTENANCE_STATUSES).optional(),
  priority: z.enum(MAINTENANCE_PRIORITIES).optional(),
  houseId: positiveId.optional(),
  page,
  limit,
});

export const listAdminBillsQuerySchema = z.object({
  status: z.enum(BILL_STATUSES).optional(),
  contractId: positiveId.optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  houseId: positiveId.optional(),
  page,
  limit,
});

export type ListAdminPaymentsQuery = z.infer<typeof listAdminPaymentsQuerySchema>;
export type ListAdminContractsQuery = z.infer<typeof listAdminContractsQuerySchema>;
export type ListAdminDepositsQuery = z.infer<typeof listAdminDepositsQuerySchema>;
export type ListAdminSettlementsQuery = z.infer<typeof listAdminSettlementsQuerySchema>;
export type ListAdminMaintenanceQuery = z.infer<typeof listAdminMaintenanceQuerySchema>;
export type ListAdminBillsQuery = z.infer<typeof listAdminBillsQuerySchema>;
