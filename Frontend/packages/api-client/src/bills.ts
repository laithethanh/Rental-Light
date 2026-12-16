import type {
  Bill,
  BillDetail,
  BillStatus,
  CancelBillInput,
  CreateAdhocBillInput,
  GenerateBillsInput,
  GenerateBillsResult,
  IssueBillsInput,
  IssueBillsResult,
  MeterReading,
  MeterReadingBulkInput,
  PaginatedItems,
  Payment,
  PaymentStatus,
  ReadingType,
  UpdateBillInput,
  UpsertRoomReadingsInput,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface ListHouseReadingsQuery {
  year?: number;
  month?: number;
  roomId?: number;
  readingType?: ReadingType;
}

export interface ListBillsQuery {
  page?: number;
  limit?: number;
  status?: BillStatus;
  month?: number;
  year?: number;
}

export interface ListBillPaymentsQuery {
  page?: number;
  limit?: number;
  status?: PaymentStatus;
}

export const createLandlordBillsApi = (api: ApiClient) => ({
  listHouseReadings: (houseId: number, query: ListHouseReadingsQuery = {}) =>
    api
      .get<{ readings: MeterReading[] }>(
        `/houses/${houseId}/meter-readings`,
        { params: query },
      )
      .then((data) => data.readings),

  upsertRoomReadings: (roomId: number, input: UpsertRoomReadingsInput) =>
    api
      .put<{ readings: MeterReading[] }>(
        `/rooms/${roomId}/meter-readings`,
        input,
      )
      .then((data) => data.readings),

  bulkUpsertReadings: (houseId: number, input: MeterReadingBulkInput) =>
    api
      .post<{ readings: MeterReading[] }>(
        `/houses/${houseId}/meter-readings/bulk`,
        input,
      )
      .then((data) => data.readings),

  generateBills: (houseId: number, input: GenerateBillsInput) =>
    api.post<GenerateBillsResult>(
      `/houses/${houseId}/bills/generate`,
      input,
    ),

  listHouseBills: (houseId: number, query: ListBillsQuery = {}) =>
    api.paginated<Bill>({
      method: "GET",
      url: `/houses/${houseId}/bills`,
      params: query,
    }),

  getBill: (billId: number) => api.get<BillDetail>(`/bills/${billId}`),

  updateBill: (billId: number, input: UpdateBillInput) =>
    api.patch<BillDetail>(`/bills/${billId}`, input),

  issueBill: (billId: number) =>
    api.post<BillDetail>(`/bills/${billId}/issue`),

  issueHouseBills: (houseId: number, input: IssueBillsInput) =>
    api.post<IssueBillsResult>(`/houses/${houseId}/bills/issue`, input),

  cancelBill: (billId: number, input: CancelBillInput = {}) =>
    api.post<BillDetail>(`/bills/${billId}/cancel`, input),

  createAdhocBill: (contractId: number, input: CreateAdhocBillInput) =>
    api.post<BillDetail>(`/contracts/${contractId}/bills`, input),

  listBillPayments: (billId: number, query: ListBillPaymentsQuery = {}) =>
    api.get<PaginatedItems<Payment>>(`/bills/${billId}/payments`, {
      params: query,
    }),
});

export type LandlordBillsApi = ReturnType<typeof createLandlordBillsApi>;
