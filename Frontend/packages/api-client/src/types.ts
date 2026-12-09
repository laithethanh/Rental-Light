import type { AxiosRequestConfig } from "axios";

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
  pagination?: Pagination;
}

export interface ApiErrorEnvelope {
  success: false;
  code?: string;
  message: string;
  details?: unknown;
  requestId?: string;
}

export type ApiEnvelope<T> = ApiSuccessEnvelope<T> | ApiErrorEnvelope;

export interface PaginatedResult<T> {
  data: T[];
  pagination: Pagination | null;
}

export interface ApiRequestConfig extends AxiosRequestConfig {
  idempotencyKey?: string;
  skipAuth?: boolean;
  skipRefresh?: boolean;
}
