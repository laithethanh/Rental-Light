import type {
  AdminSubscriptionInvoice,
  LandlordSubscription,
  SubscriptionInvoiceStatus,
  SubscriptionPaymentResult,
  SubscriptionPricing,
  SubscriptionStatus,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface ListAdminSubscriptionsQuery {
  page?: number;
  limit?: number;
  status?: SubscriptionStatus;
}

export interface ListAdminSubscriptionInvoicesQuery {
  page?: number;
  limit?: number;
  status?: SubscriptionInvoiceStatus;
  houseId?: number;
  landlordId?: number;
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
    api.paginated<LandlordSubscription>({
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
  getAdmin: async (subscriptionId: number): Promise<LandlordSubscription> => {
    const response = await api.get<{ subscription: LandlordSubscription }>(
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
});

export type SubscriptionApi = ReturnType<typeof createSubscriptionApi>;
