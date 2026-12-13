import {
  createBillingApi,
  createContractApi,
  createDepositApi,
  createFavoriteApi,
  createFileApi,
  createHandoverApi,
  createListingApi,
  createMaintenanceApi,
  createMeApi,
  createMoveOutApi,
  createNotificationApi,
  createPaymentApi,
  createPublicApi,
  createRentalRequestApi,
  createUploadApi,
} from "@repo/api-client";
import { api } from "./api";

export const publicApi = createPublicApi(api);
export const meApi = createMeApi(api);
export const favoriteApi = createFavoriteApi(api);
export const notificationApi = createNotificationApi(api);
export const rentalRequestApi = createRentalRequestApi(api);
export const depositApi = createDepositApi(api);
export const contractApi = createContractApi(api);
export const handoverApi = createHandoverApi(api);
export const fileApi = createFileApi(api);
export const moveOutApi = createMoveOutApi(api);
export const billingApi = createBillingApi(api);
export const paymentApi = createPaymentApi(api);
export const maintenanceApi = createMaintenanceApi(api);
export const listingApi = createListingApi(api);
export const uploadApi = createUploadApi(api);
