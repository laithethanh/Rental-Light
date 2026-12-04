const TEST_ENV: Record<string, string> = {
  NODE_ENV: 'test',
  TRUST_PROXY: '0',
  CORS_ORIGIN: '*',
  CORS_CREDENTIALS: 'true',
  JWT_ACCESS_SECRET: 'test-access-secret-at-least-32-characters-long',
  OTP_HASH_PEPPER: 'test-otp-pepper-at-least-32-characters-long',
  REFRESH_REQUIRE_ATTEMPT_ID: 'true',
  REFRESH_COOKIE_SECURE: 'false',
  REFRESH_COOKIE_SAME_SITE: 'strict',
  TURNSTILE_ENABLED: 'false',
  SMS_PROVIDER: 'console',
  EMAIL_PROVIDER: 'console',
  DB_HOST: '127.0.0.1',
  DB_PORT: '3306',
  DB_USER: 'rms_test',
  DB_PASSWORD: 'rms_test_password',
  DB_NAME: 'rental_management_system_test',
  DB_DIALECT: 'mysql',
  DB_LOGGING: 'false',
  DB_POOL_MAX: '5',
  DB_POOL_MIN: '0',
  JSON_LIMIT: '100kb',
  CLOUDINARY_FOLDER_PREFIX: 'rms/test',
  CLAMAV_ENABLED: 'false',
  MEDIA_CLEANUP_ENABLED: 'false',
};

for (const [key, value] of Object.entries(TEST_ENV)) {
  process.env[key] = value;
}
