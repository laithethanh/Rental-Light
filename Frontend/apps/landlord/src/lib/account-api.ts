import {
  createAuthApi,
  createFileApi,
  createLandlordApi,
  createMeApi,
  createNotificationApi,
  createUploadApi,
} from "@repo/api-client";
import { api } from "./api";

export const meApi = createMeApi(api);
export const uploadApi = createUploadApi(api);
export const landlordAccountApi = createLandlordApi(api);
export const accountAuthApi = createAuthApi(api);
export const fileApi = createFileApi(api);
export const notificationApi = createNotificationApi(api);

export {
  ApiError,
  extractValidationIssues,
  getApiErrorMessage,
  toApiError,
} from "@repo/api-client";
export type {
  ContactChangeConfirmInput,
  ContactChangeRequestInput,
  ContactVerifyConfirmInput,
  ContactVerifyRequestInput,
} from "@repo/api-client";
