import {
  clearAuth,
  createApiClient,
  DEFAULT_API_BASE_URL,
  getAccessToken,
  setAccessToken,
} from "@repo/api-client";

export const api = createApiClient({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_BASE_URL,
  clientApp: "tenant",
  getAccessToken,
  onAccessTokenRefreshed: setAccessToken,
  onAuthFailure: clearAuth,
});
