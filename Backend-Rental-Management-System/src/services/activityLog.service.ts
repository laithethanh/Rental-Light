import type { Transaction } from 'sequelize';
import { ActivityLog } from '../models';
import type { RequestContext } from './session.service';

const REDACTED_VALUE = '[REDACTED]';

const SENSITIVE_KEY_FRAGMENTS = [
  'password',
  'passwd',
  'pwd',
  'token',
  'secret',
  'authorization',
  'apikey',
  'privatekey',
  'otp',
  'codehash',
  'cccd',
  'citizenid',
  'identitynumber',
  'idcard',
  'nationalid',
  'identificationnumber',
  'accountnumber',
  'bankaccount',
  'accountholder',
  'bankbin',
  'cardnumber',
];

const normalizeKey = (key: string): string => key.replace(/[^a-z0-9]/gi, '').toLowerCase();

const isSensitiveKey = (key: string): boolean => {
  const normalized = normalizeKey(key);
  return SENSITIVE_KEY_FRAGMENTS.some((fragment) => normalized.includes(fragment));
};

const sanitizeActivityValue = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(sanitizeActivityValue);
  }

  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [
        key,
        isSensitiveKey(key) ? REDACTED_VALUE : sanitizeActivityValue(nested),
      ]),
    );
  }

  return value;
};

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
      oldData: sanitizeActivityValue(input.oldData ?? null),
      newData: sanitizeActivityValue(input.newData ?? null),
      ipAddress: input.context?.ipAddress ?? null,
      userAgent: input.context?.userAgent ?? null,
    },
    options.transaction === undefined ? {} : { transaction: options.transaction },
  );
};