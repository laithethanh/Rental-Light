import type {
  AdminSubscription,
  AdminSubscriptionInvoice,
  LandlordSubscription,
  SubscriptionInvoiceStatus,
  SubscriptionPaymentResult,
  SubscriptionPaymentReturnResult,
  SubscriptionPricing,
  SubscriptionStatus,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface ListAdminSubscriptionsQuery {
  page?: number;
  limit?: number;
  status?: SubscriptionStatus;
  q?: string;
}

export interface ListAdminSubscriptionInvoicesQuery {
  page?: number;
  limit?: number;
  status?: SubscriptionInvoiceStatus;
  houseId?: number;
  landlordId?: number;
  q?: string;
}

export const createSubscriptionApi = (api: ApiClient) => ({
  getPricing: async (): Promise<SubscriptionPricing> => {
    const response = await api.get<{ pricing: SubscriptionPricing }>(
      "/landlord/subscription-pricing",
    );

    return response.pricing;
  },
  listMine: async (): Promise<LandlordSubscription[]> => {
    const response = await api.get<{ subscriptions: LandlordSubscription[] }>(
      "/landlord/subscriptions",
    );

    return response.subscriptions;
  },
  getMine: async (houseId: number): Promise<LandlordSubscription> => {
    const response = await api.get<{ subscription: LandlordSubscription }>(
      `/landlord/subscriptions/${houseId}`,
    );

    return response.subscription;
  },
  listAdmin: (query: ListAdminSubscriptionsQuery = {}) =>
    api.paginated<AdminSubscription>({
      method: "GET",
      url: "/admin/subscriptions",
      params: query,
    }),
  listAdminInvoices: (query: ListAdminSubscriptionInvoicesQuery = {}) =>
    api.paginated<AdminSubscriptionInvoice>({
      method: "GET",
      url: "/admin/subscription-invoices",
      params: query,
    }),
  getAdmin: async (subscriptionId: number): Promise<AdminSubscription> => {
    const response = await api.get<{ subscription: AdminSubscription }>(
      `/admin/subscriptions/${subscriptionId}`,
    );

    return response.subscription;
  },
  sync: (houseId?: number) =>
    api.post<{ synced: number }>(
      "/admin/subscriptions/sync",
      undefined,
      houseId === undefined ? {} : { params: { houseId } },
    ),
  payInvoice: (
    invoiceId: number,
    idempotencyKey: string,
  ): Promise<SubscriptionPaymentResult> =>
    api.post<SubscriptionPaymentResult>(
      `/landlord/subscription-invoices/${invoiceId}/pay`,
      undefined,
      { idempotencyKey },
    ),
  verifyVnpayReturn: (
    query: Record<string, string>,
  ): Promise<SubscriptionPaymentReturnResult> =>
    api.get<SubscriptionPaymentReturnResult>("/public/payments/vnpay/return", {
      params: query,
      skipAuth: true,
      skipRefresh: true,
    }),
});

export type SubscriptionApi = ReturnType<typeof createSubscriptionApi>;
