import type {
  AdminBillDetail,
  AdminBillListItem,
  AdminContractDetail,
  AdminContractListItem,
  AdminDepositDetail,
  AdminDepositListItem,
  AdminMaintenanceDetail,
  AdminMaintenanceListItem,
  AdminPaymentDetail,
  AdminPaymentListItem,
  AdminSettlementDetail,
  AdminSettlementListItem,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface AdminOperationsListQuery {
  page?: number;
  limit?: number;
  houseId?: number;
  status?: string;
}

export const createAdminOperationsApi = (api: ApiClient) => ({
  listPayments: (query: AdminOperationsListQuery & { landlordId?: number }) =>
    api.paginated<AdminPaymentListItem>({
      method: "GET",
      url: "/admin/payments",
      params: query,
    }),
  getPayment: async (paymentId: number): Promise<AdminPaymentDetail> => {
    const response = await api.get<{ payment: AdminPaymentDetail }>(
      `/admin/payments/${paymentId}`,
    );

    return response.payment;
  },
  listContracts: (query: AdminOperationsListQuery) =>
    api.paginated<AdminContractListItem>({
      method: "GET",
      url: "/admin/contracts",
      params: query,
    }),
  getContract: async (contractId: number): Promise<AdminContractDetail> => {
    const response = await api.get<{ contract: AdminContractDetail }>(
      `/admin/contracts/${contractId}`,
    );

    return response.contract;
  },
  listDeposits: (query: AdminOperationsListQuery) =>
    api.paginated<AdminDepositListItem>({
      method: "GET",
      url: "/admin/deposits",
      params: query,
    }),
  getDeposit: async (depositId: number): Promise<AdminDepositDetail> => {
    const response = await api.get<{ deposit: AdminDepositDetail }>(
      `/admin/deposits/${depositId}`,
    );

    return response.deposit;
  },
  listSettlements: (query: AdminOperationsListQuery) =>
    api.paginated<AdminSettlementListItem>({
      method: "GET",
      url: "/admin/settlements",
      params: query,
    }),
  getSettlement: async (
    settlementId: number,
  ): Promise<AdminSettlementDetail> => {
    const response = await api.get<{ settlement: AdminSettlementDetail }>(
      `/admin/settlements/${settlementId}`,
    );

    return response.settlement;
  },
  listMaintenance: (
    query: AdminOperationsListQuery & { priority?: string },
  ) =>
    api.paginated<AdminMaintenanceListItem>({
      method: "GET",
      url: "/admin/maintenance-requests",
      params: query,
    }),
  getMaintenance: async (
    requestId: number,
  ): Promise<AdminMaintenanceDetail> => {
    const response = await api.get<{
      maintenanceRequest: AdminMaintenanceDetail;
    }>(`/admin/maintenance-requests/${requestId}`);

    return response.maintenanceRequest;
  },
  listBills: (
    query: AdminOperationsListQuery & { contractId?: number; month?: number; year?: number },
  ) =>
    api.paginated<AdminBillListItem>({
      method: "GET",
      url: "/admin/bills",
      params: query,
    }),
  getBill: (billId: number) =>
    api.get<AdminBillDetail>(`/admin/bills/${billId}`),
});

export type AdminOperationsApi = ReturnType<typeof createAdminOperationsApi>;
