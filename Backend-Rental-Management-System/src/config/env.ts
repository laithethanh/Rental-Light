import dotenv from 'dotenv';

dotenv.config({ quiet: true });

interface RequiredOptions {
  allowEmpty?: boolean;
}

const readString = (key: string, fallback: string): string => {
  const value = process.env[key]?.trim();
  return value ? value : fallback;
};

const readRequired = (key: string, options: RequiredOptions = {}): string => {
  const value = process.env[key];

  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  const trimmed = value.trim();

  if (!options.allowEmpty && trimmed === '') {
    throw new Error(`Environment variable ${key} must not be empty`);
  }

  return options.allowEmpty ? value : trimmed;
};

const readInteger = (
  key: string,
  fallback: number,
  { min = 0, max = Number.MAX_SAFE_INTEGER }: { min?: number; max?: number } = {},
): number => {
  const raw = process.env[key];

  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }

  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
};

const readBoolean = (key: string, fallback: boolean): boolean => {
  const raw = process.env[key]?.trim().toLowerCase();

  if (raw === undefined || raw === '') {
    return fallback;
  }

  if (['true', '1', 'yes', 'on'].includes(raw)) {
    return true;
  }

  if (['false', '0', 'no', 'off'].includes(raw)) {
    return false;
  }

  return fallback;
};

export type DatabaseDialect = 'mysql';

const readDialect = (key: string, fallback: DatabaseDialect): DatabaseDialect => {
  const raw = process.env[key]?.trim().toLowerCase();
  return raw === 'mysql' ? raw : fallback;
};

const nodeEnv = readString('NODE_ENV', 'development');

export const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: readInteger('PORT', 8000, { min: 1, max: 65535 }),
  corsOrigin: readString('CORS_ORIGIN', '*'),
  jsonLimit: readString('JSON_LIMIT', '10mb'),
  db: {
    host: readRequired('DB_HOST'),
    port: readInteger('DB_PORT', 3306, { min: 1, max: 65535 }),
    user: readRequired('DB_USER'),
    password: readRequired('DB_PASSWORD', { allowEmpty: true }),
    name: readRequired('DB_NAME'),
    dialect: readDialect('DB_DIALECT', 'mysql'),
    logging: readBoolean('DB_LOGGING', false),
    pool: {
      max: readInteger('DB_POOL_MAX', 10, { min: 1 }),
      min: readInteger('DB_POOL_MIN', 0, { min: 0 }),
      acquireMs: readInteger('DB_POOL_ACQUIRE_MS', 60_000, { min: 1 }),
      idleMs: readInteger('DB_POOL_IDLE_MS', 10_000, { min: 1 }),
    },
  },
} as const;
