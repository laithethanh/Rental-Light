import {
  createContractApi,
  createHandoverApi,
  createLandlordDepositApi,
  createLandlordRentalRequestApi,
} from "@repo/api-client";
import { api } from "./api";

export const landlordRentalRequestApi = createLandlordRentalRequestApi(api);
export const landlordDepositApi = createLandlordDepositApi(api);
export const contractApi = createContractApi(api);
export const handoverApi = createHandoverApi(api);
