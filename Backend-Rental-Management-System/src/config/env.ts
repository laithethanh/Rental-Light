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

const nodeEnv = readEnum<'development' | 'test' | 'production'>(
  'NODE_ENV',
  ['development', 'test', 'production'],
  'development',
);
const isProduction = nodeEnv === 'production';
const appName = readString('APP_NAME', 'Rental Management System');
const corsOrigin = readString('CORS_ORIGIN', '*');
const corsCredentials = readBoolean('CORS_CREDENTIALS', true);
const passwordMinLength = readInteger('PASSWORD_MIN_LENGTH', 8, { min: 8, max: 128 });
const passwordMaxLength = readInteger('PASSWORD_MAX_LENGTH', 128, { min: 8, max: 128 });
const trustProxyRaw = process.env.TRUST_PROXY?.trim() ?? '';
const trustProxy = readTrustProxy('TRUST_PROXY');
const refreshRequireAttemptId = readBoolean('REFRESH_REQUIRE_ATTEMPT_ID', true);
const refreshCookieSecure = readBoolean('REFRESH_COOKIE_SECURE', isProduction);
const refreshCookieSameSite = readEnum<'strict' | 'lax' | 'none'>(
  'REFRESH_COOKIE_SAME_SITE',
  ['strict', 'lax', 'none'],
  'strict',
);

if (isProduction && trustProxyRaw === '') {
  throw new Error(
    'TRUST_PROXY must be set explicitly in production: "0" for direct traffic, or the proxy hop count / IP list when behind a proxy',
  );
}

if (isProduction && trustProxy === true) {
  throw new Error(
    'TRUST_PROXY must be a proxy hop count or IP/subnet list in production, not "true"',
  );
}

if (isProduction && trustProxy === false) {
  console.warn(
    '[env] TRUST_PROXY=0 in production: X-Forwarded-For is ignored, so rate limits and logged IPs use the direct peer address. Set the proxy hop count / IP list when running behind Cloudflare, Nginx or a load balancer.',
  );
}

if (isProduction && !refreshRequireAttemptId) {
  throw new Error('REFRESH_REQUIRE_ATTEMPT_ID must be true in production');
}

if (isProduction && !refreshCookieSecure) {
  throw new Error('REFRESH_COOKIE_SECURE must be true in production');
}

if (isProduction && refreshCookieSameSite === 'none') {
  throw new Error('REFRESH_COOKIE_SAME_SITE must be "strict" or "lax" in production');
}

if (isProduction && corsCredentials && corsOrigin === '*') {
  throw new Error('CORS_ORIGIN must not be "*" when CORS_CREDENTIALS is true in production');
}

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

const jwtAccessSecret = readString('JWT_ACCESS_SECRET', '');

if (isProduction && jwtAccessSecret.length < 32) {
  throw new Error('JWT_ACCESS_SECRET must be at least 32 characters in production');
}

if (!isProduction && jwtAccessSecret === '') {
  console.warn('[env] JWT_ACCESS_SECRET is not set; using an insecure development value');
}

const turnstileEnabled = readBoolean('TURNSTILE_ENABLED', isProduction);
const turnstileSecretKey = readString('TURNSTILE_SECRET_KEY', '');
const turnstileExpectedHostname = readString('TURNSTILE_EXPECTED_HOSTNAME', '');

if (turnstileEnabled && turnstileSecretKey === '') {
  throw new Error('Missing required environment variable: TURNSTILE_SECRET_KEY');
}

if (isProduction && !turnstileEnabled) {
  throw new Error('TURNSTILE_ENABLED must be true in production');
}

if (isProduction && turnstileExpectedHostname === '') {
  throw new Error('TURNSTILE_EXPECTED_HOSTNAME is required in production');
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

const cloudinaryCloudName = readString('CLOUDINARY_CLOUD_NAME', '');
const cloudinaryApiKey = readString('CLOUDINARY_API_KEY', '');
const cloudinaryApiSecret = readString('CLOUDINARY_API_SECRET', '');
const cloudinaryFolderPrefix = readString('CLOUDINARY_FOLDER_PREFIX', `rms/${nodeEnv}`);
const cloudinaryConfigured =
  cloudinaryCloudName !== '' && cloudinaryApiKey !== '' && cloudinaryApiSecret !== '';

if (isProduction && !cloudinaryConfigured) {
  throw new Error(
    'CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET are required in production',
  );
}

if (!isProduction && cloudinaryCloudName !== '' && !cloudinaryConfigured) {
  console.warn('[env] Cloudinary is partially configured; uploads will be rejected');
}

const uploadMaxStoredBytes = readInteger('UPLOAD_MAX_STORED_BYTES', 26_214_400, {
  min: 1,
  max: 26_214_400,
});
const uploadMaxInputBytes = readInteger('UPLOAD_MAX_INPUT_BYTES', 26_214_400, {
  min: 1,
  max: 26_214_400,
});
const uploadMaxImageBytes = readInteger('UPLOAD_MAX_IMAGE_BYTES', 8_388_608, {
  min: 1,
  max: 26_214_400,
});
const uploadMaxDocumentBytes = readInteger('UPLOAD_MAX_DOCUMENT_BYTES', 20_971_520, {
  min: 1,
  max: 26_214_400,
});

if (uploadMaxStoredBytes > uploadMaxInputBytes) {
  throw new Error('UPLOAD_MAX_STORED_BYTES must be less than or equal to UPLOAD_MAX_INPUT_BYTES');
}

if (uploadMaxImageBytes > uploadMaxStoredBytes) {
  throw new Error('UPLOAD_MAX_IMAGE_BYTES must be less than or equal to UPLOAD_MAX_STORED_BYTES');
}

if (uploadMaxDocumentBytes > uploadMaxStoredBytes) {
  throw new Error(
    'UPLOAD_MAX_DOCUMENT_BYTES must be less than or equal to UPLOAD_MAX_STORED_BYTES',
  );
}

const clamavEnabled = readBoolean('CLAMAV_ENABLED', isProduction);
const clamavHost = readString('CLAMAV_HOST', '127.0.0.1');
const clamavPort = readInteger('CLAMAV_PORT', 3310, { min: 1, max: 65_535 });
const clamavTimeoutMs = readInteger('CLAMAV_TIMEOUT_MS', 30_000, {
  min: 1_000,
  max: 120_000,
});

if (isProduction && !clamavEnabled) {
  throw new Error('CLAMAV_ENABLED must be true in production');
}

const directUploadEnabled = readBoolean('UPLOAD_DIRECT_ENABLED', !isProduction);

if (isProduction && directUploadEnabled) {
  throw new Error('UPLOAD_DIRECT_ENABLED must be false in production');
}

export const env = {
  nodeEnv,
  isProduction,
  appName,
  port: readInteger('PORT', 8000, { min: 1, max: 65535 }),
  corsOrigin,
  corsCredentials,
  jsonLimit: readString('JSON_LIMIT', '100kb'),
  trustProxy,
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
    accessToken: {
      secret: jwtAccessSecret || 'development-only-access-token-secret',
      ttlMinutes: readInteger('JWT_ACCESS_TTL_MINUTES', 15, { min: 1, max: 1440 }),
      issuer: readString('JWT_ISSUER', appName),
      audience: readString('JWT_AUDIENCE', 'rental-management-system'),
    },
    refreshToken: {
      ttlDays: readInteger('REFRESH_TOKEN_TTL_DAYS', 7, { min: 1, max: 90 }),
      reuseGraceSeconds: readInteger('REFRESH_REUSE_GRACE_SECONDS', 30, {
        min: 0,
        max: 300,
      }),
      requireAttemptId: refreshRequireAttemptId,
      cookieName: readString('REFRESH_COOKIE_NAME', 'rms_refresh_token'),
      cookieSecure: refreshCookieSecure,
      cookieSameSite: refreshCookieSameSite,
      cookieDomain: readString('REFRESH_COOKIE_DOMAIN', ''),
    },
    session: {
      absoluteTtlDays: readInteger('SESSION_ABSOLUTE_TTL_DAYS', 30, { min: 1, max: 365 }),
    },
    rbac: {
      permissionCacheTtlSeconds: readInteger('RBAC_CACHE_TTL_SECONDS', 30, { min: 1, max: 300 }),
    },
    loginLock: {
      maxFailedAttempts: readInteger('LOGIN_MAX_FAILED_ATTEMPTS', 5, { min: 1, max: 20 }),
      lockMinutes: readInteger('LOGIN_LOCK_MINUTES', 15, { min: 1, max: 1440 }),
    },
    rateLimit: {
      otpWindowMinutes: readInteger('OTP_RATE_WINDOW_MINUTES', 10, { min: 1, max: 60 }),
      otpMaxPerIp: readInteger('OTP_RATE_MAX_PER_IP', 10, { min: 1, max: 100 }),
      registerWindowMinutes: readInteger('REGISTER_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      registerMaxPerIp: readInteger('REGISTER_RATE_MAX_PER_IP', 20, { min: 1, max: 100 }),
      loginWindowMinutes: readInteger('LOGIN_RATE_WINDOW_MINUTES', 10, { min: 1, max: 60 }),
      loginMaxPerIp: readInteger('LOGIN_RATE_MAX_PER_IP', 20, { min: 1, max: 100 }),
      loginIdentifierWindowMinutes: readInteger('LOGIN_IDENTIFIER_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      loginIdentifierMax: readInteger('LOGIN_IDENTIFIER_RATE_MAX', 30, {
        min: 1,
        max: 300,
      }),
      refreshWindowMinutes: readInteger('REFRESH_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      refreshMaxPerIp: readInteger('REFRESH_RATE_MAX_PER_IP', 60, { min: 1, max: 300 }),
      forgotPasswordWindowMinutes: readInteger(
        'PASSWORD_FORGOT_RATE_WINDOW_MINUTES',
        10,
        { min: 1, max: 60 },
      ),
      forgotPasswordMaxPerIp: readInteger('PASSWORD_FORGOT_RATE_MAX_PER_IP', 10, {
        min: 1,
        max: 100,
      }),
      resetPasswordWindowMinutes: readInteger(
        'PASSWORD_RESET_RATE_WINDOW_MINUTES',
        10,
        { min: 1, max: 60 },
      ),
      resetPasswordMaxPerIp: readInteger('PASSWORD_RESET_RATE_MAX_PER_IP', 20, {
        min: 1,
        max: 100,
      }),
      changePasswordWindowMinutes: readInteger(
        'PASSWORD_CHANGE_RATE_WINDOW_MINUTES',
        10,
        { min: 1, max: 60 },
      ),
      changePasswordMaxPerIp: readInteger('PASSWORD_CHANGE_RATE_MAX_PER_IP', 20, {
        min: 1,
        max: 100,
      }),
      changePasswordIpWindowMinutes: readInteger(
        'PASSWORD_CHANGE_IP_RATE_WINDOW_MINUTES',
        10,
        { min: 1, max: 60 },
      ),
      changePasswordIpMaxPerIp: readInteger('PASSWORD_CHANGE_IP_RATE_MAX_PER_IP', 30, {
        min: 1,
        max: 300,
      }),
      logoutWindowMinutes: readInteger('LOGOUT_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      logoutMaxPerUser: readInteger('LOGOUT_RATE_MAX_PER_USER', 60, { min: 1, max: 300 }),
      contactChangeOtpRequestWindowMinutes: readInteger(
        'CONTACT_CHANGE_OTP_REQUEST_RATE_WINDOW_MINUTES',
        10,
        { min: 1, max: 60 },
      ),
      contactChangeOtpRequestMax: readInteger('CONTACT_CHANGE_OTP_REQUEST_RATE_MAX', 5, {
        min: 1,
        max: 100,
      }),
      contactChangeOtpConfirmWindowMinutes: readInteger(
        'CONTACT_CHANGE_OTP_CONFIRM_RATE_WINDOW_MINUTES',
        10,
        { min: 1, max: 60 },
      ),
      contactChangeOtpConfirmMax: readInteger('CONTACT_CHANGE_OTP_CONFIRM_RATE_MAX', 10, {
        min: 1,
        max: 100,
      }),
      deleteAccountWindowMinutes: readInteger(
        'DELETE_ACCOUNT_RATE_WINDOW_MINUTES',
        10,
        { min: 1, max: 60 },
      ),
      deleteAccountMax: readInteger('DELETE_ACCOUNT_RATE_MAX', 3, { min: 1, max: 100 }),
      avatarUploadWindowMinutes: readInteger('AVATAR_UPLOAD_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      avatarUploadMax: readInteger('AVATAR_UPLOAD_RATE_MAX', 20, { min: 1, max: 100 }),
      avatarUploadIpWindowMinutes: readInteger('AVATAR_UPLOAD_IP_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      avatarUploadIpMax: readInteger('AVATAR_UPLOAD_IP_RATE_MAX', 60, { min: 1, max: 1000 }),
      uploadPresignWindowMinutes: readInteger('UPLOAD_PRESIGN_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      uploadPresignMax: readInteger('UPLOAD_PRESIGN_RATE_MAX', 30, { min: 1, max: 300 }),
      uploadCompleteWindowMinutes: readInteger('UPLOAD_COMPLETE_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      uploadCompleteMax: readInteger('UPLOAD_COMPLETE_RATE_MAX', 60, { min: 1, max: 300 }),
      uploadProxyWindowMinutes: readInteger('UPLOAD_PROXY_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      uploadProxyMax: readInteger('UPLOAD_PROXY_RATE_MAX', 20, { min: 1, max: 300 }),
      fileSignedUrlWindowMinutes: readInteger('FILE_SIGNED_URL_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      fileSignedUrlMax: readInteger('FILE_SIGNED_URL_RATE_MAX', 120, { min: 1, max: 600 }),
      sessionListWindowMinutes: readInteger(
        'SESSION_LIST_RATE_WINDOW_MINUTES',
        10,
        { min: 1, max: 60 },
      ),
      sessionListMax: readInteger('SESSION_LIST_RATE_MAX', 60, { min: 1, max: 300 }),
      sessionRevokeWindowMinutes: readInteger(
        'SESSION_REVOKE_RATE_WINDOW_MINUTES',
        10,
        { min: 1, max: 60 },
      ),
      sessionRevokeMax: readInteger('SESSION_REVOKE_RATE_MAX', 30, { min: 1, max: 300 }),
      adminReadWindowMinutes: readInteger('ADMIN_READ_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      adminReadMax: readInteger('ADMIN_READ_RATE_MAX', 120, { min: 1, max: 1000 }),
      adminWriteWindowMinutes: readInteger('ADMIN_WRITE_RATE_WINDOW_MINUTES', 10, {
        min: 1,
        max: 60,
      }),
      adminWriteMax: readInteger('ADMIN_WRITE_RATE_MAX', 30, { min: 1, max: 1000 }),
    },
  },
  turnstile: {
    enabled: turnstileEnabled,
    siteKey: readString('TURNSTILE_SITE_KEY', ''),
    secretKey: turnstileSecretKey,
    expectedHostname: turnstileExpectedHostname,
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
  cloudinary: {
    configured: cloudinaryConfigured,
    cloudName: cloudinaryCloudName,
    apiKey: cloudinaryApiKey,
    apiSecret: cloudinaryApiSecret,
    folderPrefix: cloudinaryFolderPrefix,
  },
  clamav: {
    enabled: clamavEnabled,
    host: clamavHost,
    port: clamavPort,
    timeoutMs: clamavTimeoutMs,
  },
  upload: {
    directEnabled: directUploadEnabled,
    tmpDir: readString('UPLOAD_TMP_DIR', 'storage/tmp/uploads'),
    maxInputBytes: uploadMaxInputBytes,
    maxStoredBytes: uploadMaxStoredBytes,
    maxImageBytes: uploadMaxImageBytes,
    maxDocumentBytes: uploadMaxDocumentBytes,
    maxImagePixels: readInteger('UPLOAD_MAX_IMAGE_PIXELS', 25_000_000, {
      min: 1,
      max: 100_000_000,
    }),
    concurrency: readInteger('UPLOAD_CONCURRENCY', 2, { min: 1, max: 16 }),
    processConcurrency: readInteger('UPLOAD_PROCESS_CONCURRENCY', 2, { min: 1, max: 16 }),
    presignTtlMinutes: readInteger('UPLOAD_PRESIGN_TTL_MINUTES', 15, {
      min: 5,
      max: 60,
    }),
    signedUrlTtlSeconds: readInteger('UPLOAD_SIGNED_URL_TTL_SECONDS', 600, {
      min: 60,
      max: 3600,
    }),
  },
  media: {
    cleanupEnabled: readBoolean('MEDIA_CLEANUP_ENABLED', true),
    cleanupIntervalMs: readInteger('MEDIA_CLEANUP_INTERVAL_MS', 3_600_000, {
      min: 60_000,
    }),
    pendingTtlMinutes: readInteger('MEDIA_PENDING_TTL_MINUTES', 75, {
      min: 5,
      max: 1440,
    }),
    deleteRetryMinutes: readInteger('MEDIA_DELETE_RETRY_MINUTES', 60, {
      min: 5,
      max: 1440,
    }),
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
