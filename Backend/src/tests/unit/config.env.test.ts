import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

const PRODUCTION_ENV: Record<string, string> = {
  NODE_ENV: 'production',
  REDIS_URL: 'redis://127.0.0.1:6379/0',
  TRUST_PROXY: '1',
  CORS_ORIGIN: 'https://app.example.com',
  CORS_CREDENTIALS: 'true',
  REFRESH_REQUIRE_ATTEMPT_ID: 'true',
  REFRESH_COOKIE_SECURE: 'true',
  REFRESH_COOKIE_SAME_SITE: 'strict',
  OTP_HASH_PEPPER: 'p'.repeat(32),
  JWT_ACCESS_SECRET: 's'.repeat(32),
  TURNSTILE_ENABLED: 'true',
  TURNSTILE_SECRET_KEY: 'turnstile-secret',
  TURNSTILE_EXPECTED_HOSTNAME: 'app.example.com',
  SMS_PROVIDER: 'speedsms',
  SPEEDSMS_ACCESS_TOKEN: 'speedsms-token',
  EMAIL_PROVIDER: 'resend',
  RESEND_API_KEY: 'resend-key',
  MAIL_FROM_EMAIL: 'no-reply@example.com',
  CLOUDINARY_CLOUD_NAME: 'rms-cloud',
  CLOUDINARY_API_KEY: 'cloudinary-key',
  CLOUDINARY_API_SECRET: 'cloudinary-secret',
  UPLOAD_DIRECT_ENABLED: 'false',
  DB_HOST: '127.0.0.1',
  DB_PORT: '3306',
  DB_USER: 'rms',
  DB_PASSWORD: '',
  DB_NAME: 'rms',
  PASSWORD_MIN_LENGTH: '8',
  PASSWORD_MAX_LENGTH: '128',
};

const loadEnv = async (overrides: Record<string, string | undefined> = {}) => {
  vi.resetModules();
  vi.unstubAllEnvs();

  for (const [key, value] of Object.entries({ ...PRODUCTION_ENV, ...overrides })) {
    vi.stubEnv(key, value);
  }

  return import('../../config/env.js');
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('Env config - production guards', () => {
  it('nạp cấu hình production hợp lệ', async () => {
    const { env } = await loadEnv();

    expect(env.nodeEnv).toBe('production');
    expect(env.isProduction).toBe(true);
    expect(env.trustProxy).toBe(1);
    expect(env.corsOrigin).toBe('https://app.example.com');
    expect(env.auth.refreshToken.cookieSecure).toBe(true);
    expect(env.auth.refreshToken.requireAttemptId).toBe(true);
    expect(env.turnstile.enabled).toBe(true);
    expect(env.turnstile.expectedHostnames).toEqual(['app.example.com']);
    expect(env.sms.provider).toBe('speedsms');
    expect(env.email.provider).toBe('resend');
    expect(env.upload.directEnabled).toBe(false);
  });

  it('nhận nhiều hostname Turnstile phân tách bằng dấu phẩy', async () => {
    const { env } = await loadEnv({
      TURNSTILE_EXPECTED_HOSTNAME: ' App.Example.com , admin.example.com,tenant.example.com ',
    });

    expect(env.turnstile.expectedHostnames).toEqual([
      'app.example.com',
      'admin.example.com',
      'tenant.example.com',
    ]);
  });

  it('cho phép tắt SMS OTP ở production', async () => {
    const { env } = await loadEnv({ SMS_PROVIDER: 'disabled', SPEEDSMS_ACCESS_TOKEN: '' });

    expect(env.sms.provider).toBe('disabled');
  });

  it('từ chối bật direct upload ở production', async () => {
    await expect(loadEnv({ UPLOAD_DIRECT_ENABLED: 'true' })).rejects.toThrow(
      /UPLOAD_DIRECT_ENABLED must be false/,
    );
  });

  it('bắt buộc khai báo TRUST_PROXY', async () => {
    await expect(loadEnv({ TRUST_PROXY: undefined })).rejects.toThrow(/TRUST_PROXY must be set/);
  });

  it('từ chối TRUST_PROXY=true', async () => {
    await expect(loadEnv({ TRUST_PROXY: 'true' })).rejects.toThrow(/not "true"/);
  });

  it('bắt buộc bật attempt id', async () => {
    await expect(loadEnv({ REFRESH_REQUIRE_ATTEMPT_ID: 'false' })).rejects.toThrow(
      /REFRESH_REQUIRE_ATTEMPT_ID must be true/,
    );
  });

  it('bắt buộc cookie secure', async () => {
    await expect(loadEnv({ REFRESH_COOKIE_SECURE: 'false' })).rejects.toThrow(
      /REFRESH_COOKIE_SECURE must be true/,
    );
  });

  it('từ chối SameSite=none', async () => {
    await expect(loadEnv({ REFRESH_COOKIE_SAME_SITE: 'none' })).rejects.toThrow(
      /must be "strict" or "lax"/,
    );
  });

  it('từ chối CORS wildcard khi gửi credentials', async () => {
    await expect(
      loadEnv({ CORS_ORIGIN: '*', CORS_CREDENTIALS: 'true' }),
    ).rejects.toThrow(/CORS_ORIGIN must not be "\*"/);
  });

  it('bắt buộc pepper và secret đủ dài', async () => {
    await expect(loadEnv({ OTP_HASH_PEPPER: 'short' })).rejects.toThrow(
      /OTP_HASH_PEPPER must be at least 32/,
    );
    await expect(loadEnv({ JWT_ACCESS_SECRET: 'short' })).rejects.toThrow(
      /JWT_ACCESS_SECRET must be at least 32/,
    );
  });

  it('bắt buộc bật turnstile và cấu hình đầy đủ', async () => {
    await expect(loadEnv({ TURNSTILE_ENABLED: 'false' })).rejects.toThrow(
      /TURNSTILE_ENABLED must be true/,
    );
    await expect(loadEnv({ TURNSTILE_SECRET_KEY: '' })).rejects.toThrow(
      /TURNSTILE_SECRET_KEY/,
    );
    await expect(loadEnv({ TURNSTILE_EXPECTED_HOSTNAME: '' })).rejects.toThrow(
      /TURNSTILE_EXPECTED_HOSTNAME/,
    );
  });

  it('bắt buộc nhà cung cấp SMS/email thật', async () => {
    await expect(loadEnv({ SMS_PROVIDER: 'console' })).rejects.toThrow(
      /SMS_PROVIDER must not be "console"/,
    );
    await expect(loadEnv({ EMAIL_PROVIDER: 'console' })).rejects.toThrow(
      /EMAIL_PROVIDER must not be "console"/,
    );
  });

  it('bắt buộc token/khóa của nhà cung cấp', async () => {
    await expect(loadEnv({ SPEEDSMS_ACCESS_TOKEN: '' })).rejects.toThrow(
      /SPEEDSMS_ACCESS_TOKEN/,
    );
    await expect(
      loadEnv({ SPEEDSMS_SMS_TYPE: '3', SPEEDSMS_SENDER: '' }),
    ).rejects.toThrow(/SPEEDSMS_SENDER/);
    await expect(loadEnv({ RESEND_API_KEY: '' })).rejects.toThrow(/RESEND_API_KEY/);
    await expect(loadEnv({ MAIL_FROM_EMAIL: '' })).rejects.toThrow(/MAIL_FROM_EMAIL/);
  });

  it('bắt buộc cấu hình Cloudinary', async () => {
    await expect(loadEnv({ CLOUDINARY_CLOUD_NAME: '' })).rejects.toThrow(
      /CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET/,
    );
    await expect(loadEnv({ CLOUDINARY_API_KEY: '' })).rejects.toThrow(
      /CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET/,
    );
    await expect(loadEnv({ CLOUDINARY_API_SECRET: '' })).rejects.toThrow(
      /CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET/,
    );
  });

  it('từ chối PASSWORD_MAX_LENGTH nhỏ hơn PASSWORD_MIN_LENGTH', async () => {
    await expect(
      loadEnv({ PASSWORD_MIN_LENGTH: '20', PASSWORD_MAX_LENGTH: '10' }),
    ).rejects.toThrow(/PASSWORD_MAX_LENGTH must be greater/);
  });

  it('từ chối NODE_ENV không hợp lệ', async () => {
    await expect(loadEnv({ NODE_ENV: 'staging' })).rejects.toThrow(/Invalid NODE_ENV/);
  });

  it('bắt buộc biến DB không được rỗng', async () => {
    await expect(loadEnv({ DB_HOST: '   ' })).rejects.toThrow(/DB_HOST must not be empty/);
    await expect(loadEnv({ DB_USER: '   ' })).rejects.toThrow(/DB_USER must not be empty/);
  });

  it('báo lỗi khi biến bắt buộc bị thiếu hoàn toàn', async () => {
    await expect(loadEnv({ DB_HOST: undefined })).rejects.toThrow(
      /Missing required environment variable: DB_HOST/,
    );
  });

  it('bắt buộc REDIS_URL ở production', async () => {
    await expect(loadEnv({ REDIS_URL: '' })).rejects.toThrow(/REDIS_URL is required/);
    await expect(loadEnv({ REDIS_URL: undefined })).rejects.toThrow(/REDIS_URL is required/);
  });

  it('từ chối REDIS_KEY_PREFIX có ký tự lạ', async () => {
    await expect(loadEnv({ REDIS_KEY_PREFIX: 'bad prefix' })).rejects.toThrow(
      /REDIS_KEY_PREFIX may only contain/,
    );
  });

  it('cảnh báo khi TRUST_PROXY=0 ở production', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { env } = await loadEnv({ TRUST_PROXY: '0' });

    expect(env.trustProxy).toBe(false);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('TRUST_PROXY=0 in production'));
  });

  it('bắt buộc khóa mã hóa định danh ở production', async () => {
    await expect(loadEnv({ ID_CARD_ENCRYPTION_KEYS: '' })).rejects.toThrow(
      /Missing required environment variable: ID_CARD_ENCRYPTION_KEYS/,
    );
    await expect(loadEnv({ ID_CARD_ENCRYPTION_KEYS: undefined })).rejects.toThrow(
      /Missing required environment variable: ID_CARD_ENCRYPTION_KEYS/,
    );
  });
});

describe('Env config - development defaults', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  const loadDevelopment = async (overrides: Record<string, string | undefined> = {}) => {
    vi.resetModules();
    vi.unstubAllEnvs();
    const base: Record<string, string | undefined> = {
      NODE_ENV: 'development',
      TRUST_PROXY: '0',
      DB_HOST: '127.0.0.1',
      DB_USER: 'root',
      DB_PASSWORD: '',
      DB_NAME: 'rms',
      OTP_HASH_PEPPER: '',
      JWT_ACCESS_SECRET: '',
      TURNSTILE_ENABLED: 'false',
      UPLOAD_DIRECT_ENABLED: 'true',
      ...overrides,
    };

    for (const [key, value] of Object.entries(base)) {
      vi.stubEnv(key, value);
    }

    return import('../../config/env.js');
  };

  it('dùng giá trị mặc định an toàn cho môi trường dev', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { env } = await loadDevelopment();

    expect(env.isProduction).toBe(false);
    expect(env.trustProxy).toBe(false);
    expect(env.auth.refreshToken.cookieSecure).toBe(false);
    expect(env.auth.refreshToken.requireAttemptId).toBe(true);
    expect(env.sms.provider).toBe('console');
    expect(env.email.provider).toBe('console');
    expect(env.turnstile.enabled).toBe(false);
    expect(env.upload.directEnabled).toBe(true);
    expect(env.auth.otp.hashPepper).toBe('development-only-otp-pepper');
    expect(env.auth.accessToken.secret).toBe('development-only-access-token-secret');
    expect(warnSpy).toHaveBeenCalled();
  });

  it('đọc số nguyên hợp lệ và bỏ qua giá trị sai', async () => {
    const { env } = await loadDevelopment({ PORT: 'abc', DB_POOL_MAX: '4' });

    expect(env.port).toBe(8000);
    expect(env.db.pool.max).toBe(4);
  });

  it('bỏ qua số nguyên ngoài khoảng', async () => {
    const { env } = await loadDevelopment({ PORT: '70000' });

    expect(env.port).toBe(8000);
  });

  it('đọc boolean theo nhiều cách viết', async () => {
    const truthy = await loadDevelopment({ REFRESH_REQUIRE_ATTEMPT_ID: 'yes' });
    expect(truthy.env.auth.refreshToken.requireAttemptId).toBe(true);

    const falsy = await loadDevelopment({ REFRESH_REQUIRE_ATTEMPT_ID: 'off' });
    expect(falsy.env.auth.refreshToken.requireAttemptId).toBe(false);

    const fallback = await loadDevelopment({ REFRESH_REQUIRE_ATTEMPT_ID: 'garbage' });
    expect(fallback.env.auth.refreshToken.requireAttemptId).toBe(true);
  });

  it('đọc TRUST_PROXY dạng số, false và danh sách IP', async () => {
    const hops = await loadDevelopment({ TRUST_PROXY: '2' });
    expect(hops.env.trustProxy).toBe(2);

    const disabled = await loadDevelopment({ TRUST_PROXY: 'false' });
    expect(disabled.env.trustProxy).toBe(false);

    const subnet = await loadDevelopment({ TRUST_PROXY: '10.0.0.0/8' });
    expect(subnet.env.trustProxy).toBe('10.0.0.0/8');
  });

  it('đọc các giới hạn mật khẩu và argon2', async () => {
    const { env } = await loadDevelopment({
      PASSWORD_MIN_LENGTH: '10',
      PASSWORD_MAX_LENGTH: '64',
      ARGON2_TIME_COST: '3',
    });

    expect(env.auth.password.minLength).toBe(10);
    expect(env.auth.password.maxLength).toBe(64);
    expect(env.auth.argon2.timeCost).toBe(3);
  });

  it('dùng fallback khi enum rỗng', async () => {
    const { env } = await loadDevelopment({ SMS_PROVIDER: '', EMAIL_PROVIDER: '' });

    expect(env.sms.provider).toBe('console');
    expect(env.email.provider).toBe('console');
  });

  it('dùng fallback khi keyring và secret rỗng', async () => {
    const { env } = await loadDevelopment({
      ID_CARD_ENCRYPTION_KEYS: '',
      BANK_ACCOUNT_ENCRYPTION_KEYS: '',
      ID_CARD_HMAC_KEY: '',
      BANK_ACCOUNT_HMAC_KEY: '',
      ID_CARD_ACTIVE_KEY_ID: '',
      BANK_ACCOUNT_ACTIVE_KEY_ID: '',
    });

    expect(env.security.idCard.activeKeyId).toBe('v1');
    expect(env.security.bankAccount.activeKeyId).toBe('v1');
  });

  it('từ chối keyring không có khóa', async () => {
    await expect(loadDevelopment({ ID_CARD_ENCRYPTION_KEYS: ' , ' })).rejects.toThrow(
      /must contain at least one key/,
    );
  });

  it('từ chối keyring sai định dạng', async () => {
    await expect(loadDevelopment({ ID_CARD_ENCRYPTION_KEYS: 'v1' })).rejects.toThrow(
      /entries must have the form/,
    );
    await expect(loadDevelopment({ ID_CARD_ENCRYPTION_KEYS: 'v1:' })).rejects.toThrow(
      /entries must have the form/,
    );
  });

  it('từ chối keyring có id sai', async () => {
    await expect(
      loadDevelopment({
        ID_CARD_ENCRYPTION_KEYS: 'bad:bSz+FQliS5ap/0xMg7tjsJnipCcWXzgCKY9dL5PqwMw=',
      }),
    ).rejects.toThrow(/must match v<number>/);
  });

  it('từ chối keyring không đủ 32 byte', async () => {
    await expect(loadDevelopment({ ID_CARD_ENCRYPTION_KEYS: 'v1:short' })).rejects.toThrow(
      /must decode to exactly 32 bytes/,
    );
  });

  it('từ chối active key id không tồn tại', async () => {
    await expect(loadDevelopment({ ID_CARD_ACTIVE_KEY_ID: 'v9' })).rejects.toThrow(
      /references unknown key id/,
    );
  });

  it('từ chối hmac key không đủ 32 byte', async () => {
    await expect(loadDevelopment({ ID_CARD_HMAC_KEY: 'short' })).rejects.toThrow(
      /must decode to exactly 32 bytes/,
    );
  });

  it('dùng mysql khi dialect không hỗ trợ', async () => {
    const { env } = await loadDevelopment({ DB_DIALECT: 'postgres' });

    expect(env.db.dialect).toBe('mysql');
  });

  it('cảnh báo khi thiếu khóa mã hóa ở dev', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await loadDevelopment({ BANK_ACCOUNT_HMAC_KEY: '' });
    await loadDevelopment({ BANK_ACCOUNT_HMAC_KEY: undefined });

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Field encryption keys'));
  });

  it('không cảnh báo Cloudinary khi cấu hình đầy đủ', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { env } = await loadDevelopment({
      CLOUDINARY_CLOUD_NAME: 'rms-cloud',
      CLOUDINARY_API_KEY: 'key',
      CLOUDINARY_API_SECRET: 'secret',
    });

    expect(env.cloudinary.configured).toBe(true);
    expect(warnSpy).not.toHaveBeenCalledWith(
      expect.stringContaining('Cloudinary is partially configured'),
    );
  });

  it('từ chối giới hạn upload không nhất quán', async () => {
    await expect(
      loadDevelopment({ UPLOAD_MAX_STORED_BYTES: '100', UPLOAD_MAX_INPUT_BYTES: '50' }),
    ).rejects.toThrow(/UPLOAD_MAX_STORED_BYTES must be less/);
    await expect(
      loadDevelopment({
        UPLOAD_MAX_STORED_BYTES: '50',
        UPLOAD_MAX_INPUT_BYTES: '200',
        UPLOAD_MAX_IMAGE_BYTES: '100',
      }),
    ).rejects.toThrow(/UPLOAD_MAX_IMAGE_BYTES must be less/);
    await expect(
      loadDevelopment({
        UPLOAD_MAX_STORED_BYTES: '50',
        UPLOAD_MAX_INPUT_BYTES: '200',
        UPLOAD_MAX_IMAGE_BYTES: '40',
        UPLOAD_MAX_DOCUMENT_BYTES: '100',
      }),
    ).rejects.toThrow(/UPLOAD_MAX_DOCUMENT_BYTES must be less/);
  });
});
