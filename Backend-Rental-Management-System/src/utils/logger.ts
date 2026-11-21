import { getRequestLogContext } from './logContext';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

type SafeLogField =
  | 'requestId'
  | 'errorType'
  | 'errorCode'
  | 'provider'
  | 'operation'
  | 'reason'
  | 'httpStatus'
  | 'channel'
  | 'purpose'
  | 'identifierType'
  | 'status'
  | 'durationMs'
  | 'method'
  | 'route';

export type LogFields = Partial<Record<SafeLogField, string | number>>;

const SAFE_STRING_FIELDS: ReadonlySet<SafeLogField> = new Set([
  'requestId',
  'errorType',
  'errorCode',
  'provider',
  'operation',
  'reason',
  'channel',
  'purpose',
  'identifierType',
  'method',
  'route',
]);

const SAFE_LOG_FIELDS: ReadonlySet<SafeLogField> = new Set([
  ...SAFE_STRING_FIELDS,
  'httpStatus',
  'status',
  'durationMs',
]);

const isSafeString = (field: SafeLogField, value: string): boolean => {
  if (field === 'requestId') {
    return /^[A-Za-z0-9._-]{8,128}$/.test(value);
  }

  if (field === 'route') {
    return /^[A-Za-z0-9/_:.*?()-]{1,256}$/.test(value);
  }

  if (field === 'method') {
    return /^(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD|OTHER)$/.test(value);
  }

  return /^[A-Za-z0-9_.:-]{1,64}$/.test(value);
};

const write = (level: LogLevel, event: string, fields: LogFields = {}): void => {
  const entry: Record<string, string | number> = {
    timestamp: new Date().toISOString(),
    level,
    type: event,
  };

  for (const [rawField, value] of Object.entries(fields)) {
    const field = rawField as SafeLogField;

    if (field === 'requestId' || !SAFE_LOG_FIELDS.has(field)) {
      continue;
    }

    if (SAFE_STRING_FIELDS.has(field) && typeof value === 'string') {
      if (isSafeString(field, value)) {
        entry[field] = value;
      }
      continue;
    }

    if (
      (field === 'httpStatus' || field === 'status' || field === 'durationMs') &&
      typeof value === 'number' &&
      Number.isFinite(value)
    ) {
      entry[field] = value;
    }
  }

  const requestId = getRequestLogContext()?.requestId ?? fields.requestId;

  if (typeof requestId === 'string' && isSafeString('requestId', requestId)) {
    entry.requestId = requestId;
  }

  console[level](JSON.stringify(entry));
};

export const logger = {
  debug: (event: string, fields?: LogFields): void => write('debug', event, fields),
  info: (event: string, fields?: LogFields): void => write('info', event, fields),
  warn: (event: string, fields?: LogFields): void => write('warn', event, fields),
  error: (event: string, fields?: LogFields): void => write('error', event, fields),
};
