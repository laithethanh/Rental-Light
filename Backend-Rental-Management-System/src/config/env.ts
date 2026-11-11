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

const readEnum = <T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): T => {
  const raw = process.env[key]?.trim().toLowerCase();

  if (raw === undefined || raw === '') {
    return fallback;
  }

  if (!allowed.includes(raw as T)) {
    throw new Error(`Invalid ${key}: "${raw}". Allowed values: ${allowed.join(', ')}`);
  }

  return raw as T;
};

const readTrustProxy = (key: string): boolean | number | string => {
  const raw = process.env[key]?.trim();

  if (raw === undefined || raw === '' || raw === '0' || raw.toLowerCase() === 'false') {
    return false;
  }

  if (raw.toLowerCase() === 'true') {
    return true;
  }

  const numeric = Number(raw);
  return Number.isInteger(numeric) && numeric >= 0 ? numeric : raw;
};

export type DatabaseDialect = 'mysql';
export type SmsProviderName = 'console' | 'speedsms';
export type EmailProviderName = 'console' | 'resend';

const readDialect = (key: string, fallback: DatabaseDialect): DatabaseDialect => {
  const raw = process.env[key]?.trim().toLowerCase();
  return raw === 'mysql' ? raw : fallback;
};

const nodeEnv = readString('NODE_ENV', 'development');
const isProduction = nodeEnv === 'production';
const appName = readString('APP_NAME', 'Rental Management System');
const passwordMinLength = readInteger('PASSWORD_MIN_LENGTH', 8, { min: 8, max: 128 });
const passwordMaxLength = readInteger('PASSWORD_MAX_LENGTH', 128, { min: 8, max: 128 });

if (passwordMaxLength < passwordMinLength) {
  throw new Error('PASSWORD_MAX_LENGTH must be greater than or equal to PASSWORD_MIN_LENGTH');
}

const otpHashPepper = readString('OTP_HASH_PEPPER', '');

if (isProduction && otpHashPepper.length < 32) {
  throw new Error('OTP_HASH_PEPPER must be at least 32 characters in production');
}

if (!isProduction && otpHashPepper === '') {
  console.warn('[env] OTP_HASH_PEPPER is not set; using an insecure development value');
}

const turnstileEnabled = readBoolean('TURNSTILE_ENABLED', true);
const turnstileSecretKey = readString('TURNSTILE_SECRET_KEY', '');

if (turnstileEnabled && turnstileSecretKey === '') {
  throw new Error('Missing required environment variable: TURNSTILE_SECRET_KEY');
}

if (isProduction && !turnstileEnabled) {
  throw new Error('TURNSTILE_ENABLED must be true in production');
}

const smsProvider = readEnum<SmsProviderName>(
  'SMS_PROVIDER',
  ['console', 'speedsms'],
  isProduction ? 'speedsms' : 'console',
);
const speedsmsAccessToken = readString('SPEEDSMS_ACCESS_TOKEN', '');
const speedsmsSender = readString('SPEEDSMS_SENDER', '');
const speedsmsSmsType = readInteger('SPEEDSMS_SMS_TYPE', 4, { min: 1, max: 10 });

if (isProduction && smsProvider === 'console') {
  throw new Error('SMS_PROVIDER must not be "console" in production');
}

if (smsProvider === 'speedsms' && speedsmsAccessToken === '') {
  throw new Error('Missing required environment variable: SPEEDSMS_ACCESS_TOKEN');
}

if (smsProvider === 'speedsms' && [3, 5].includes(speedsmsSmsType) && speedsmsSender === '') {
  throw new Error('Missing required environment variable: SPEEDSMS_SENDER');
}

const emailProvider = readEnum<EmailProviderName>(
  'EMAIL_PROVIDER',
  ['console', 'resend'],
  isProduction ? 'resend' : 'console',
);
const resendApiKey = readString('RESEND_API_KEY', '');
const mailFromEmail = readString('MAIL_FROM_EMAIL', '');

if (isProduction && emailProvider === 'console') {
  throw new Error('EMAIL_PROVIDER must not be "console" in production');
}

if (emailProvider === 'resend' && resendApiKey === '') {
  throw new Error('Missing required environment variable: RESEND_API_KEY');
}

if (emailProvider === 'resend' && mailFromEmail === '') {
  throw new Error('Missing required environment variable: MAIL_FROM_EMAIL');
}

export const env = {
  nodeEnv,
  isProduction,
  appName,
  port: readInteger('PORT', 8000, { min: 1, max: 65535 }),
  corsOrigin: readString('CORS_ORIGIN', '*'),
  jsonLimit: readString('JSON_LIMIT', '10mb'),
  trustProxy: readTrustProxy('TRUST_PROXY'),
  auth: {
    password: {
      minLength: passwordMinLength,
      maxLength: passwordMaxLength,
    },
    argon2: {
      memoryKib: readInteger('ARGON2_MEMORY_KIB', 19_456, { min: 8_192 }),
      timeCost: readInteger('ARGON2_TIME_COST', 2, { min: 1 }),
      parallelism: readInteger('ARGON2_PARALLELISM', 1, { min: 1 }),
    },
    otp: {
      hashPepper: otpHashPepper || 'development-only-otp-pepper',
      ttlSeconds: readInteger('OTP_TTL_SECONDS', 300, { min: 60, max: 900 }),
      maxAttempts: readInteger('OTP_MAX_ATTEMPTS', 5, { min: 1, max: 10 }),
      resendCooldownSeconds: readInteger('OTP_RESEND_COOLDOWN_SECONDS', 60, {
        min: 60,
        max: 600,
      }),
      maxSendsPerTargetPerDay: readInteger('OTP_MAX_SENDS_PER_TARGET_PER_DAY', 5, {
        min: 1,
        max: 50,
      }),
    },
    rateLimit: {
      otpWindowMinutes: readInteger('OTP_RATE_WINDOW_MINUTES', 10, { min: 1, max: 60 }),
      otpMaxPerIp: readInteger('OTP_RATE_MAX_PER_IP', 10, { min: 1, max: 100 }),
      registerWindowMinutes: readInteger('REGISTER_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      registerMaxPerIp: readInteger('REGISTER_RATE_MAX_PER_IP', 20, { min: 1, max: 100 }),
    },
  },
  turnstile: {
    enabled: turnstileEnabled,
    siteKey: readString('TURNSTILE_SITE_KEY', ''),
    secretKey: turnstileSecretKey,
    expectedHostname: readString('TURNSTILE_EXPECTED_HOSTNAME', ''),
  },
  sms: {
    provider: smsProvider,
    speedsms: {
      apiUrl: readString('SPEEDSMS_API_URL', 'https://api.speedsms.vn/index.php'),
      accessToken: speedsmsAccessToken,
      sender: speedsmsSender,
      smsType: speedsmsSmsType,
    },
  },
  email: {
    provider: emailProvider,
    resend: {
      apiKey: resendApiKey,
    },
    fromName: readString('MAIL_FROM_NAME', appName),
    fromEmail: mailFromEmail,
  },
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
