import type { NextFunction, Request, Response } from 'express';
import { appError } from '../utils/AppError';

export const notFoundHandler = (_req: Request, _res: Response, next: NextFunction): void => {
  next(appError('ROUTE_NOT_FOUND'));
};
