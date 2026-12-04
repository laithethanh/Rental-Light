import type { NextFunction, Request, Response } from 'express';
import { getAccessSnapshot } from '../services/rbac.service';
import { appError } from '../utils/AppError';

export const loadAccessSnapshot = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  if (req.auth === undefined) {
    next(appError('UNAUTHENTICATED'));
    return;
  }

  try {
    const access = await getAccessSnapshot(req.auth.userId);

    if (access.status === 'locked') {
      next(appError('ACCOUNT_NOT_ACTIVE'));
      return;
    }

    req.rbac = access;
    next();
  } catch (error) {
    next(error);
  }
};
