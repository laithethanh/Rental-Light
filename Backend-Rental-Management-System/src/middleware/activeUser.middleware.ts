import type { NextFunction, Request, Response } from 'express';
import { getAuthenticatedUser } from '../services/user.service';
import { appError } from '../utils/AppError';
import { assertUserActive } from '../utils/userStatus';

export const requireActiveUser = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  if (req.auth === undefined) {
    next(appError('UNAUTHENTICATED'));
    return;
  }

  try {
    const user = await getAuthenticatedUser(req.auth.userId);
    assertUserActive(user);
    next();
  } catch (error) {
    next(error);
  }
};
