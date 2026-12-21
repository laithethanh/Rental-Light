import axios, { AxiosHeaders } from "axios";
import type {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from "axios";
import { ApiError, toApiError } from "./errors";
import type {
  ApiEnvelope,
  ApiRequestConfig,
  ApiSuccessEnvelope,
  PaginatedResult,
} from "./types";

export const DEFAULT_API_BASE_URL = "http://localhost:8000/api";

const DEFAULT_REFRESH_PATH = "/auth/refresh";
const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_REFRESH_GRACE_ATTEMPTS = 4;
const REFRESH_LOCK_NAME = "rental-management:auth-refresh";
const ATTEMPT_KEY_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
const SKIP_REFRESH_SEGMENTS = [
  "/auth/login",
  "/auth/register",
  "/auth/otp",
  "/auth/password",
];

interface InternalApiRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
  skipAuth?: boolean;
  skipRefresh?: boolean;
  idempotencyKey?: string;
}

interface RefreshLockManager {
  request: <T>(name: string, callback: () => Promise<T>) => Promise<T>;
}

const withRefreshLock = <T>(run: () => Promise<T>): Promise<T> => {
  const locks = (
    globalThis.navigator as { locks?: RefreshLockManager } | undefined
  )?.locks;

  if (locks === undefined || typeof locks.request !== "function") {
    return run();
  }

  return locks.request(REFRESH_LOCK_NAME, run);
};

const wait = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

export interface CreateApiClientOptions {
  baseURL: string;
  withCredentials?: boolean;
  timeoutMs?: number;
  refreshPath?: string;
  clientApp?: string;
  getAccessToken?: () => string | null;
  onAccessTokenRefreshed?: (accessToken: string) => void;
  onAuthFailure?: () => void;
}

export interface ApiClient {
  instance: AxiosInstance;
  request<T>(config: ApiRequestConfig): Promise<T>;
  get<T>(url: string, config?: ApiRequestConfig): Promise<T>;
  post<T>(url: string, data?: unknown, config?: ApiRequestConfig): Promise<T>;
  put<T>(url: string, data?: unknown, config?: ApiRequestConfig): Promise<T>;
  patch<T>(url: string, data?: unknown, config?: ApiRequestConfig): Promise<T>;
  delete<T>(url: string, config?: ApiRequestConfig): Promise<T>;
  paginated<T>(config: ApiRequestConfig): Promise<PaginatedResult<T>>;
  refresh(): Promise<string>;
}

const createAttemptKey = (): string => {
  const cryptoObject = (
    globalThis as {
      crypto?: { randomUUID?: () => string };
    }
  ).crypto;
  const uuid = cryptoObject?.randomUUID?.();

  if (typeof uuid === "string" && uuid !== "") {
    return uuid.replace(/-/g, "");
  }

  let key = "";

  for (let index = 0; index < 32; index += 1) {
    key += ATTEMPT_KEY_CHARS.charAt(
      Math.floor(Math.random() * ATTEMPT_KEY_CHARS.length),
    );
  }

  return key;
};

const unwrap = <T>(envelope: ApiEnvelope<T>): T => {
  if (envelope.success !== true) {
    throw new ApiError(0, envelope.message, {
      code: envelope.code,
      details: envelope.details,
      requestId: envelope.requestId,
    });
  }

  return envelope.data;
};

export function createApiClient(options: CreateApiClientOptions): ApiClient {
  const baseURL = options.baseURL.replace(/\/+$/, "");
  const refreshPath = options.refreshPath ?? DEFAULT_REFRESH_PATH;
  const clientApp = options.clientApp?.trim().toLowerCase() || undefined;

  const instance = axios.create({
    baseURL,
    timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    withCredentials: options.withCredentials ?? true,
  });

  const refreshClient = axios.create({
    baseURL,
    timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    withCredentials: true,
  });

  let refreshPromise: Promise<string> | null = null;

  const performRefresh = (): Promise<string> =>
    withRefreshLock(async () => {
      for (let attempt = 0; attempt < MAX_REFRESH_GRACE_ATTEMPTS; attempt += 1) {
        let response;

        try {
          response = await refreshClient.post<
            ApiSuccessEnvelope<{ tokens: { accessToken: string } }>
          >(refreshPath, undefined, {
            headers: {
              "x-refresh-attempt-id": createAttemptKey(),
              ...(clientApp !== undefined ? { "x-client-app": clientApp } : {}),
            },
            withCredentials: true,
          });
        } catch (error) {
          const apiError = toApiError(error);
          const isGraceConflict =
            apiError.status === 409 && apiError.code === "REFRESH_IN_GRACE";

          if (
            !isGraceConflict ||
            attempt >= MAX_REFRESH_GRACE_ATTEMPTS - 1
          ) {
            throw apiError;
          }

          const delaySeconds = Math.min(
            Math.max(apiError.retryAfterSeconds ?? 1, 0.25),
            10,
          );
          await wait(delaySeconds * 1000);
          continue;
        }

        const accessToken = response.data?.data?.tokens?.accessToken;

        if (typeof accessToken !== "string" || accessToken === "") {
          throw new ApiError(401, "Không thể làm mới phiên đăng nhập.");
        }

        options.onAccessTokenRefreshed?.(accessToken);

        return accessToken;
      }

      throw new ApiError(401, "Không thể làm mới phiên đăng nhập.");
    });

  const refresh = (): Promise<string> => {
    if (refreshPromise !== null) {
      return refreshPromise;
    }

    const pending = performRefresh();
    refreshPromise = pending;
    pending.then(
      () => {
        if (refreshPromise === pending) {
          refreshPromise = null;
        }
      },
      () => {
        if (refreshPromise === pending) {
          refreshPromise = null;
        }
      },
    );

    return pending;
  };

  const shouldSkipRefresh = (config: InternalApiRequestConfig): boolean => {
    if (config.skipRefresh === true) {
      return true;
    }

    const url = config.url ?? "";

    if (url.includes(refreshPath)) {
      return true;
    }

    return SKIP_REFRESH_SEGMENTS.some((segment) => url.includes(segment));
  };

  instance.interceptors.request.use((config) => {
    const requestConfig = config as InternalApiRequestConfig;
    const accessToken = options.getAccessToken?.() ?? null;

    if (accessToken !== null && requestConfig.skipAuth !== true) {
      requestConfig.headers.set("Authorization", `Bearer ${accessToken}`);
    }

    if (clientApp !== undefined) {
      requestConfig.headers.set("x-client-app", clientApp);
    }

    if (requestConfig.idempotencyKey) {
      requestConfig.headers.set("Idempotency-Key", requestConfig.idempotencyKey);
    }

    return requestConfig;
  });

  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const requestConfig = error.config as InternalApiRequestConfig | undefined;
      const status = error.response?.status;

      if (
        status === 401 &&
        requestConfig !== undefined &&
        requestConfig._retry !== true &&
        !shouldSkipRefresh(requestConfig)
      ) {
        requestConfig._retry = true;

        try {
          const accessToken = await refresh();
          requestConfig.headers = AxiosHeaders.from(requestConfig.headers);
          requestConfig.headers.set("Authorization", `Bearer ${accessToken}`);

          return instance.request(requestConfig);
        } catch (refreshError) {
          options.onAuthFailure?.();
          return Promise.reject(toApiError(refreshError));
        }
      }

      return Promise.reject(toApiError(error));
    },
  );

  const request = async <T>(config: ApiRequestConfig): Promise<T> => {
    const response = await instance.request<ApiEnvelope<T>>(config);
    const payload: unknown = response.data;

    if (
      response.status === 204 ||
      payload === undefined ||
      payload === null ||
      payload === ""
    ) {
      return undefined as T;
    }

    return unwrap(payload as ApiEnvelope<T>);
  };

  const paginated = async <T>(
    config: ApiRequestConfig,
  ): Promise<PaginatedResult<T>> => {
    const response = await instance.request<ApiEnvelope<T[]>>(config);
    const envelope = response.data;

    if (envelope.success !== true) {
      throw new ApiError(0, envelope.message, {
        code: envelope.code,
        details: envelope.details,
        requestId: envelope.requestId,
      });
    }

    return { data: envelope.data, pagination: envelope.pagination ?? null };
  };

  return {
    instance,
    request,
    get: <T>(url: string, config?: ApiRequestConfig) =>
      request<T>({ ...config, method: "GET", url }),
    post: <T>(url: string, data?: unknown, config?: ApiRequestConfig) =>
      request<T>({ ...config, method: "POST", url, data }),
    put: <T>(url: string, data?: unknown, config?: ApiRequestConfig) =>
      request<T>({ ...config, method: "PUT", url, data }),
    patch: <T>(url: string, data?: unknown, config?: ApiRequestConfig) =>
      request<T>({ ...config, method: "PATCH", url, data }),
    delete: <T>(url: string, config?: ApiRequestConfig) =>
      request<T>({ ...config, method: "DELETE", url }),
    paginated,
    refresh,
  };
}
