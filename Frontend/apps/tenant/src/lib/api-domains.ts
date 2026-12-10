import {
  createBillingApi,
  createContractApi,
  createDepositApi,
  createFavoriteApi,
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
export const moveOutApi = createMoveOutApi(api);
export const billingApi = createBillingApi(api);
export const paymentApi = createPaymentApi(api);
export const maintenanceApi = createMaintenanceApi(api);
export const uploadApi = createUploadApi(api);
