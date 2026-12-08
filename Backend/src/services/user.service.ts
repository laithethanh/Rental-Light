import type { Transaction } from 'sequelize';
import { User } from '../models';
import type { UserAttributes, UserCreationAttributes } from '../models';
import type { ModelInstance } from '../models/types';
import { appError } from '../utils/AppError';

export type UserInstance = ModelInstance<UserAttributes, UserCreationAttributes>;

interface GetAuthenticatedUserOptions {
  transaction?: Transaction;
  lockForUpdate?: boolean;
}

export const getAuthenticatedUser = async (
  userId: number,
  options: GetAuthenticatedUserOptions = {},
): Promise<UserInstance> => {
  const lock =
    options.transaction !== undefined && options.lockForUpdate === true
      ? options.transaction.LOCK.UPDATE
      : undefined;

  const user = (await User.findByPk(userId, {
    ...(options.transaction === undefined ? {} : { transaction: options.transaction }),
    ...(lock === undefined ? {} : { lock }),
  })) as UserInstance | null;

  if (user === null) {
    throw appError('UNAUTHENTICATED');
  }

  return user;
};
