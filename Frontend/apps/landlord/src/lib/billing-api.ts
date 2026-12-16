import { createLandlordBillsApi } from "@repo/api-client";
import { api } from "./api";

export const landlordBillsApi = createLandlordBillsApi(api);
