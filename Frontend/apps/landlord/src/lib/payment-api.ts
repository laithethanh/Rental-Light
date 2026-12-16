import { createLandlordPaymentApi } from "@repo/api-client";
import { api } from "./api";

export const landlordPaymentApi = createLandlordPaymentApi(api);
