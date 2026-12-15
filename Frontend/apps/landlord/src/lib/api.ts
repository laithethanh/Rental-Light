import {
  clearAuth,
  createApiClient,
  DEFAULT_API_BASE_URL,
  getAccessToken,
  setAccessToken,
} from "@repo/api-client";

export const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL ?? DEFAULT_API_BASE_URL,
  clientApp: "landlord",
  getAccessToken,
  onAccessTokenRefreshed: setAccessToken,
  onAuthFailure: clearAuth,
});
