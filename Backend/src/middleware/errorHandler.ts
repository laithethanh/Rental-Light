import type { NextFunction, Request, Response } from 'express';
import { ForeignKeyConstraintError } from 'sequelize';
import { ZodError } from 'zod';
import { ERROR_CODES } from '../constants/errorCodes';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';

const formatZodIssues = (error: ZodError): Array<{ path: string; message: string }> =>
  error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));

const requestIdOf = (res: Response): string | undefined =>
  typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;

interface BodyParserErrorLike {
  type?: string;
  status?: number;
}

const parserErrorTypeOf = (error: unknown): string | undefined => {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }

  const type = (error as BodyParserErrorLike).type;

  return typeof type === 'string' ? type : undefined;
};

export const errorHandler = (
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  const requestId = requestIdOf(res);
  const parserErrorType = parserErrorTypeOf(error);

  if (parserErrorType === 'entity.too.large') {
    res.status(ERROR_CODES.PAYLOAD_TOO_LARGE.http).json({
      success: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: ERROR_CODES.PAYLOAD_TOO_LARGE.message,
      requestId,
    });
    return;
  }

  if (parserErrorType === 'entity.parse.failed') {
    res.status(ERROR_CODES.MALFORMED_JSON.http).json({
      success: false,
      code: 'MALFORMED_JSON',
      message: ERROR_CODES.MALFORMED_JSON.message,
      requestId,
    });
    return;
  }

  if (error instanceof AppError) {
    if (error.retryAfterSeconds !== undefined) {
      res.setHeader('Retry-After', String(error.retryAfterSeconds));
    }

    res.status(error.statusCode).json({
      success: error.success,
      code: error.code,
      message: error.message,
      details: error.details,
      requestId,
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(ERROR_CODES.VALIDATION_ERROR.http).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: ERROR_CODES.VALIDATION_ERROR.message,
      details: formatZodIssues(error),
      requestId,
    });
    return;
  }

  if (error instanceof ForeignKeyConstraintError) {
    res.status(ERROR_CODES.CONFLICT.http).json({
      success: false,
      code: 'CONFLICT',
      message: 'Dữ liệu tham chiếu không tồn tại hoặc đang được sử dụng.',
      requestId,
    });
    return;
  }

  logger.error('unhandled_error', {
    requestId,
    errorType:
      error instanceof Error
        ? 'Error'
        : typeof error === 'string'
          ? 'NonErrorString'
          : 'NonErrorThrown',
  });

  res.status(ERROR_CODES.INTERNAL.http).json({
    success: false,
    code: 'INTERNAL',
    message: ERROR_CODES.INTERNAL.message,
    requestId,
  });
};
