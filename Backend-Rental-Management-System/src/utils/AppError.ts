import { ERROR_CODES, type ErrorCode } from '../constants/errorCodes';

export interface AppErrorOptions {
  code?: ErrorCode;
  details?: unknown;
  retryAfterSeconds?: number;
  message?: string;
}

export class AppError extends Error {
  public readonly success: boolean = false;
  public readonly statusCode: number;
  public readonly code?: ErrorCode;
  public readonly details?: unknown;
  public readonly retryAfterSeconds?: number;

  constructor(statusCode: number, message: string, options: AppErrorOptions = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = options.code;
    this.details = options.details;
    this.retryAfterSeconds = options.retryAfterSeconds;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const appError = (code: ErrorCode, options: AppErrorOptions = {}): AppError => {
  const { message, ...rest } = options;

  return new AppError(ERROR_CODES[code].http, message ?? ERROR_CODES[code].message, {
    ...rest,
    code,
  });
};
