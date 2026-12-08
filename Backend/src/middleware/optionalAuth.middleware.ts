import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../services/token.service';
import { appError } from '../utils/AppError';

const BEARER_PATTERN = /^Bearer\s+(\S+)$/i;

export const optionalAuthenticate = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  const header = req.get('authorization');

  if (header === undefined || header.trim() === '') {
    next();
    return;
  }

  const match = BEARER_PATTERN.exec(header.trim());

  if (match === null) {
    next(appError('UNAUTHENTICATED'));
    return;
  }

  try {
    req.auth = verifyAccessToken(match[1]);
    next();
  } catch (error) {
    next(error);
  }
};
