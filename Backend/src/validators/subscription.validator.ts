import { z } from 'zod';
import {
  SUBSCRIPTION_INVOICE_STATUSES,
  SUBSCRIPTION_STATUSES,
} from '../models/listing.models';

export const subscriptionHouseParamSchema = z.object({
  houseId: z.coerce.number().int().positive(),
});

export const subscriptionIdParamSchema = z.object({
  subscriptionId: z.coerce.number().int().positive(),
});

export const subscriptionInvoiceParamSchema = z.object({
  invoiceId: z.coerce.number().int().positive(),
});

export const listAdminSubscriptionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(SUBSCRIPTION_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
});

export const syncSubscriptionsQuerySchema = z.object({
  houseId: z.coerce.number().int().positive().optional(),
});

export const listAdminSubscriptionInvoicesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(SUBSCRIPTION_INVOICE_STATUSES).optional(),
  houseId: z.coerce.number().int().positive().optional(),
  landlordId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(100).optional(),
});

export type ListAdminSubscriptionsQuery = z.infer<
  typeof listAdminSubscriptionsQuerySchema
>;
export type ListAdminSubscriptionInvoicesQuery = z.infer<
  typeof listAdminSubscriptionInvoicesQuerySchema
>;
