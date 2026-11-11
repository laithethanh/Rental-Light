import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ERROR_CODES } from '../constants/errorCodes';
import { AppError } from '../utils/AppError';

const formatZodIssues = (error: ZodError): Array<{ path: string; message: string }> =>
  error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));

export const errorHandler = (
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  if (error instanceof AppError) {
    if (error.retryAfterSeconds !== undefined) {
      res.setHeader('Retry-After', String(error.retryAfterSeconds));
    }

    res.status(error.statusCode).json({
      success: error.success,
      code: error.code,
      message: error.message,
      details: error.details,
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(ERROR_CODES.VALIDATION_ERROR.http).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: ERROR_CODES.VALIDATION_ERROR.message,
      details: formatZodIssues(error),
    });
    return;
  }

  console.error(error);
  res.status(ERROR_CODES.INTERNAL.http).json({
    success: false,
    code: 'INTERNAL',
    message: ERROR_CODES.INTERNAL.message,
  });
};
