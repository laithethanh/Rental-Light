import type { Transaction } from 'sequelize';
import { ActivityLog } from '../models';
import type { RequestContext } from './session.service';

export interface RecordActivityInput {
  userId: number | null;
  actionType: string;
  entityType?: string | null;
  entityId?: number | null;
  description?: string | null;
  oldData?: unknown;
  newData?: unknown;
  context?: RequestContext;
}

export interface RecordActivityOptions {
  transaction?: Transaction;
}

export const recordActivity = async (
  input: RecordActivityInput,
  options: RecordActivityOptions = {},
): Promise<void> => {
  await ActivityLog.create(
    {
      userId: input.userId,
      actionType: input.actionType,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      description: input.description ?? null,
      oldData: input.oldData ?? null,
      newData: input.newData ?? null,
      ipAddress: input.context?.ipAddress ?? null,
      userAgent: input.context?.userAgent ?? null,
    },
    options.transaction === undefined ? {} : { transaction: options.transaction },
  );
};