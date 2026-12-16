import {
  createLandlordDepositApi,
  createLandlordRentalRequestApi,
} from "@repo/api-client";
import { api } from "./api";

export const landlordRentalRequestApi = createLandlordRentalRequestApi(api);
export const landlordDepositApi = createLandlordDepositApi(api);
