import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { sequelize } from '../../config/database';
import { env } from '../../config/env';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import { createUser, createRoleAssignment, findRoleId, toE164Phone, updateRow } from '../helpers/factories';
import { createTestOtp, getTestOtp } from '../helpers/otp';

const otpMocks = vi.hoisted(() => ({
  sendOtpEmail: vi.fn(),
  sendOtpSms: vi.fn(),
}));

vi.mock('../../services/email/email.service', () => ({ sendOtpEmail: otpMocks.sendOtpEmail }));
vi.mock('../../services/sms/sms.service', () => ({ sendOtpSms: otpMocks.sendOtpSms }));
import { bearer, createApiAgent, createApiClient, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
const NEW_PASSWORD = 'a-brand-new-password';
const COOKIE = env.auth.refreshToken.cookieName;

let passwordHash: string;

const jsonAgent = () => createApiAgent();

const loginBody = (identifier: string, password: string) => ({ identifier, password });

const cookiePairOf = (response: { headers: Record<string, unknown> }): string => {
  const header = response.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header : [String(header)];

  return String(cookies[0]).split(';')[0];
};

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase(sequelize);
  otpMocks.sendOtpEmail.mockReset().mockResolvedValue(undefined);
  otpMocks.sendOtpSms.mockReset().mockResolvedValue(undefined);
});

afterAll(async () => {
  await sequelize.close();
});

describe('POST /api/auth/login', () => {
  it('rejects an invalid payload with field details', async () => {
    const response = await createApiClient()
      .post('/api/auth/login')
      .send({ identifier: '' })
      .expect(400);

    expect(response.body).toMatchObject({ success: false, code: 'VALIDATION_ERROR' });
    expect(response.body.details.length).toBeGreaterThan(0);
    expect(response.body.details[0]).toHaveProperty('path');
    expect(response.body.details[0]).toHaveProperty('message');
  });

  it('rejects non-JSON bodies on the cookie-issuing endpoint', async () => {
    const response = await createApiClient()
      .post('/api/auth/login')
      .set('Content-Type', 'text/plain')
      .send('identifier=0912345678&password=x')
      .expect(415);

    expect(response.body.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('returns an access token and an httpOnly refresh cookie', async () => {
    const phone = '0912000001';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });

    const response = await createApiClient()
      .post('/api/auth/login')
      .send(loginBody(phone, PASSWORD))
      .expect(200);

    expect(response.body).toMatchObject({
      success: true,
      data: {
        tokens: { tokenType: 'Bearer', expiresIn: env.auth.accessToken.ttlMinutes * 60 },
      },
    });
    expect(typeof response.body.data.tokens.accessToken).toBe('string');
    expect(response.body.data.user).toMatchObject({ phone: '+84912000001' });

    const setCookie = String(response.headers['set-cookie']);
    expect(setCookie).toContain(`${COOKIE}=`);
    expect(setCookie.toLowerCase()).toContain('httponly');
    expect(setCookie).toContain('Path=/api/auth');
  });

  it('issues a separate refresh cookie for the admin client', async () => {
    const phone = '0912000010';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });

    const response = await createApiClient()
      .post('/api/auth/login')
      .set('X-Client-App', 'admin')
      .send(loginBody(phone, PASSWORD))
      .expect(200);

    expect(String(response.headers['set-cookie'])).toContain(`${COOKIE}_admin=`);
  });

  it('only accepts the login portal matching the account role', async () => {
    const phone = '0912000012';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    await createRoleAssignment(sequelize, {
      userId,
      roleId: await findRoleId(sequelize, 'tenant'),
      scopeType: 'self',
    });

    const wrongPortal = await createApiClient()
      .post('/api/auth/login')
      .set('X-Client-App', 'landlord')
      .send(loginBody(phone, PASSWORD))
      .expect(403);
    expect(wrongPortal.body.code).toBe('AUTH_WRONG_PORTAL');

    const rightPortal = await createApiClient()
      .post('/api/auth/login')
      .set('X-Client-App', 'tenant')
      .send(loginBody(phone, PASSWORD))
      .expect(200);

    expect(rightPortal.body.data.roles).toContain('tenant');
    expect(String(rightPortal.headers['set-cookie'])).toContain(`${COOKIE}_tenant=`);
  });

  it('logs in with an email identifier', async () => {    const email = 'email-login@example.com';
    await createUser(sequelize, { email, password: passwordHash });

    const response = await createApiClient()
      .post('/api/auth/login')
      .send(loginBody(email.toUpperCase(), PASSWORD))
      .expect(200);

    expect(response.body.data.user).toMatchObject({ email });
  });

  it('hides whether the account exists and masks wrong passwords', async () => {
    const phone = '0912000002';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });

    const wrongPassword = await createApiClient()
      .post('/api/auth/login')
      .send(loginBody(phone, 'not-the-password'))
      .expect(401);
    const unknownUser = await createApiClient()
      .post('/api/auth/login')
      .send(loginBody('0999999999', PASSWORD))
      .expect(401);

    expect(wrongPassword.body.code).toBe('AUTH_INVALID_CREDENTIALS');
    expect(unknownUser.body.code).toBe('AUTH_INVALID_CREDENTIALS');
  });

  it('applies the temporary lock without leaking it to attackers', async () => {
    const phone = '0912000003';
    const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    await updateRow(sequelize, 'users', userId, {
      failedLoginCount: env.auth.loginLock.maxFailedAttempts - 1,
    });
    const agent = jsonAgent();

    const failed = await agent
      .post('/api/auth/login')
      .send(loginBody(phone, 'wrong-pass'))
      .expect(401);
    expect(failed.body.code).toBe('AUTH_INVALID_CREDENTIALS');

    const rows = (await sequelize.query(
      'SELECT lockedUntil FROM users WHERE id = ?',
      { replacements: [userId] },
    )) as unknown as [Array<{ lockedUntil: Date | null }>, unknown];
    expect(rows[0][0]?.lockedUntil).toBeInstanceOf(Date);

    await agent.post('/api/auth/login').send(loginBody(phone, PASSWORD)).expect(200);
  });
});

describe('POST /api/auth/refresh', () => {
  it('rejects a missing refresh cookie', async () => {
    const response = await createApiClient()
      .post('/api/auth/refresh')
      .set('X-Refresh-Attempt-Id', 'attempt-key-0000')
      .expect(401);

    expect(response.body.code).toBe('REFRESH_TOKEN_INVALID');
    expect(String(response.headers['set-cookie'])).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('requires the refresh attempt header', async () => {
    const response = await createApiClient()
      .post('/api/auth/refresh')
      .set('Cookie', `${COOKIE}=anything`)
      .expect(400);

    expect(response.body.code).toBe('REFRESH_ATTEMPT_ID_REQUIRED');
  });

  it('rejects an unknown refresh token and clears the cookie', async () => {
    const response = await createApiClient()
      .post('/api/auth/refresh')
      .set('Cookie', `${COOKIE}=unknown-token`)
      .set('X-Refresh-Attempt-Id', 'attempt-key-0001')
      .expect(401);

    expect(response.body.code).toBe('REFRESH_TOKEN_INVALID');
    expect(String(response.headers['set-cookie'])).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('rotates the refresh token and returns a new access token', async () => {
    const phone = '0912000004';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const agent = jsonAgent();

    const login = await agent.post('/api/auth/login').send(loginBody(phone, PASSWORD)).expect(200);
    const originalCookie = cookiePairOf(login);

    const refreshed = await agent
      .post('/api/auth/refresh')
      .set('X-Refresh-Attempt-Id', 'attempt-key-0002')
      .expect(200);

    expect(refreshed.body.data.tokens.accessToken).not.toBe(
      login.body.data.tokens.accessToken,
    );
    expect(cookiePairOf(refreshed)).not.toBe(originalCookie);

    const replay = await createApiClient()
      .post('/api/auth/refresh')
      .set('Cookie', originalCookie)
      .set('X-Refresh-Attempt-Id', 'attempt-key-0003')
      .expect(409);
    expect(replay.body.code).toBe('REFRESH_IN_GRACE');
  });

  it('keeps the admin session separate from the portal session', async () => {
    const phone = '0912000011';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });

    const adminLogin = await createApiClient()
      .post('/api/auth/login')
      .set('X-Client-App', 'admin')
      .send(loginBody(phone, PASSWORD))
      .expect(200);
    const portalLogin = await createApiClient()
      .post('/api/auth/login')
      .send(loginBody(phone, PASSWORD))
      .expect(200);

    const adminCookie = cookiePairOf(adminLogin);
    const portalCookie = cookiePairOf(portalLogin);

    await createApiClient()
      .post('/api/auth/refresh')
      .set('Cookie', adminCookie)
      .set('X-Client-App', 'admin')
      .set('X-Refresh-Attempt-Id', 'attempt-key-0010')
      .expect(200);

    const portalWithAdminCookie = await createApiClient()
      .post('/api/auth/refresh')
      .set('Cookie', adminCookie)
      .set('X-Refresh-Attempt-Id', 'attempt-key-0011')
      .expect(401);

    expect(portalWithAdminCookie.body.code).toBe('REFRESH_TOKEN_INVALID');

    const adminWithPortalCookie = await createApiClient()
      .post('/api/auth/refresh')
      .set('Cookie', portalCookie)
      .set('X-Client-App', 'admin')
      .set('X-Refresh-Attempt-Id', 'attempt-key-0012')
      .expect(401);

    expect(adminWithPortalCookie.body.code).toBe('REFRESH_TOKEN_INVALID');
  });
});

describe('POST /api/auth/logout', () => {
  it('requires an access token', async () => {
    const response = await createApiClient().post('/api/auth/logout').expect(401);

    expect(response.body.code).toBe('UNAUTHENTICATED');
  });

  it('revokes the session and clears the refresh cookie', async () => {
    const phone = '0912000005';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const agent = jsonAgent();

    const login = await agent.post('/api/auth/login').send(loginBody(phone, PASSWORD)).expect(200);
    const token = login.body.data.tokens.accessToken as string;
    const originalCookie = cookiePairOf(login);

    const logout = await agent
      .post('/api/auth/logout')
      .set('Authorization', bearer(token))
      .expect(200);

    expect(String(logout.headers['set-cookie'])).toContain(
      `${COOKIE}=`,
    );
    expect(String(logout.headers['set-cookie'])).toMatch(/Expires=Thu, 01 Jan 1970/);

    const refresh = await createApiClient()
      .post('/api/auth/refresh')
      .set('Cookie', originalCookie)
      .set('X-Refresh-Attempt-Id', 'attempt-key-0004')
      .expect(401);
    expect(refresh.body.code).toBe('SESSION_REVOKED');
  });

  it('logs out of every device and reports the count', async () => {
    const phone = '0912000006';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const first = jsonAgent();
    const second = jsonAgent();

    const login = await first.post('/api/auth/login').send(loginBody(phone, PASSWORD)).expect(200);
    await second.post('/api/auth/login').send(loginBody(phone, PASSWORD)).expect(200);

    const response = await first
      .post('/api/auth/logout-all')
      .set('Authorization', bearer(login.body.data.tokens.accessToken as string))
      .expect(200);

    expect(response.body.data.revokedSessions).toBe(2);
  });
});

describe('registration and OTP endpoints', () => {
  it('sends a registration OTP and stores the normalized phone', async () => {
    const phone = '0912000020';
    const response = await createApiClient()
      .post('/api/auth/otp/request')
      .send({
        purpose: 'register',
        channel: 'sms',
        phone,
        email: 'otp-phone@example.com',
      })
      .expect(200);

    expect(response.body.data).toMatchObject({
      channel: 'sms',
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
    });
    expect(response.body.data.targetMasked).toContain('*');
    expect(response.body.data.targetMasked).not.toBe(phone);

    const challenge = await getTestOtp({
      userId: null,
      target: '+84912000020',
      channel: 'sms',
      purpose: 'register',
    });
    expect(challenge).toMatchObject({
      target: '+84912000020',
      channel: 'sms',
      purpose: 'register',
      consumedAt: null,
    });
  });

  it('sends an email OTP for a free address', async () => {
    const email = 'otp-email@example.com';
    const response = await createApiClient()
      .post('/api/auth/otp/request')
      .send({
        purpose: 'register',
        channel: 'email',
        phone: '0912000030',
        email: `  ${email.toUpperCase()} `,
      })
      .expect(200);

    expect(response.body.data).toMatchObject({
      channel: 'email',
      targetMasked: 'o***@example.com',
    });

    const challenge = await getTestOtp({
      userId: null,
      target: email,
      channel: 'email',
      purpose: 'register',
    });
    expect(challenge).toMatchObject({ userId: null, target: email, channel: 'email' });
  });

  it('enforces the resend cooldown', async () => {
    const body = {
      purpose: 'register',
      channel: 'sms',
      phone: '0912000021',
      email: 'otp-resend@example.com',
    };
    const client = createApiClient();

    await client.post('/api/auth/otp/request').send(body).expect(200);

    const response = await client.post('/api/auth/otp/request').send(body).expect(429);

    expect(response.body.code).toBe('OTP_RESEND_TOO_SOON');
  });

  it('validates mismatched passwords', async () => {
    const response = await createApiClient()
      .post('/api/auth/register')
      .send({
        fullName: 'Nguyen Van A',
        phone: '0912000007',
        email: 'register-api@example.com',
        password: PASSWORD,
        confirmPassword: 'something-else',
        otpCode: '123456',
        otpChannel: 'sms',
      })
      .expect(400);

    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'confirmPassword' })]),
    );
  });

  it('registers a verified user through the OTP flow', async () => {
    const phone = '0912000008';
    const e164Phone = '+84912000008';
    const email = 'register-flow@example.com';
    await createTestOtp({ target: e164Phone, channel: 'sms', purpose: 'register', userId: null });
    const agent = jsonAgent();

    const response = await agent
      .post('/api/auth/register')
      .send({
        fullName: 'Tran Thi Dang Ky',
        phone,
        email,
        password: NEW_PASSWORD,
        confirmPassword: NEW_PASSWORD,
        otpCode: '123456',
        otpChannel: 'sms',
      })
      .expect(201);

    expect(response.body.data).toMatchObject({
      user: { phone: e164Phone, email },
    });

    await agent.post('/api/auth/login').send(loginBody(phone, NEW_PASSWORD)).expect(200);
  });

  it('rejects an OTP request for an already registered phone', async () => {
    const phone = '0912000009';
    await createUser(sequelize, { phone: toE164Phone(phone) });

    const response = await createApiClient()
      .post('/api/auth/otp/request')
      .send({
        purpose: 'register',
        channel: 'sms',
        phone,
        email: 'otp-taken-phone@example.com',
        turnstileToken: '',
      })
      .expect(409);

    expect(response.body.code).toBe('PHONE_ALREADY_REGISTERED');
  });

  it('validates the OTP target format', async () => {
    const response = await createApiClient()
      .post('/api/auth/otp/request')
      // This used to pass with libphonenumber-js/min because it only checked
      // general number validity, not whether the target is a mobile number.
      .send({
        purpose: 'register',
        channel: 'sms',
        phone: '123546879',
        email: 'otp-invalid-phone@example.com',
      })
      .expect(400);

    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.details[0].path).toBe('phone');
  });
});

describe('password endpoints', () => {
  it('always answers forgot-password with the same generic message', async () => {
    const response = await createApiClient()
      .post('/api/auth/password/forgot')
      .send({ identifier: 'nobody@example.com' })
      .expect(200);

    expect(response.body.message).toBe('Nếu tài khoản tồn tại, mã OTP đã được gửi.');
  });

  it('does not issue a reset OTP when the client app does not match the account portal', async () => {
    const email = 'portal-mismatch@example.com';
    const userId = await createUser(sequelize, {
      email,
      password: passwordHash,
      emailVerifiedAt: new Date(),
    });
    await createRoleAssignment(sequelize, {
      userId,
      roleId: await findRoleId(sequelize, 'landlord'),
      scopeType: 'self',
    });

    const response = await createApiClient()
      .post('/api/auth/password/forgot')
      .set('X-Client-App', 'tenant')
      .send({ identifier: email })
      .expect(200);

    expect(response.body.message).toBe('Nếu tài khoản tồn tại, mã OTP đã được gửi.');
    expect(otpMocks.sendOtpEmail).not.toHaveBeenCalled();
  });

  it('issues a reset OTP to a verified email and accepts it on reset', async () => {
    const email = 'verified-reset@example.com';
    const userId = await createUser(sequelize, {
      email,
      password: passwordHash,
      emailVerifiedAt: new Date(),
    });
    const client = createApiClient();

    const forgot = await client
      .post('/api/auth/password/forgot')
      .send({ identifier: `  ${email.toUpperCase()} ` })
      .expect(200);

    expect(forgot.body.data).toMatchObject({
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
    });

    const challenge = await getTestOtp({
      userId,
      target: email,
      channel: 'email',
      purpose: 'reset_password',
    });
    expect(challenge).toMatchObject({
      userId,
      channel: 'email',
      purpose: 'reset_password',
    });
    const otpCode = String(otpMocks.sendOtpEmail.mock.calls.at(-1)?.[1]);

    await client
      .post('/api/auth/password/reset')
      .send({
        identifier: email,
        otpCode,
        newPassword: NEW_PASSWORD,
        confirmNewPassword: NEW_PASSWORD,
      })
      .expect(200);

    await client.post('/api/auth/login').send(loginBody(email, NEW_PASSWORD)).expect(200);
  });

  it('resets the password with a valid OTP and invalidates old sessions', async () => {
    const phone = '0912000010';
    const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    await createTestOtp({
      target: '+84912000010',
      channel: 'sms',
      purpose: 'reset_password',
      userId,
    });
    const agent = jsonAgent();

    const login = await agent
      .post('/api/auth/login')
      .send(loginBody(phone, PASSWORD))
      .expect(200);
    const originalCookie = cookiePairOf(login);

    await agent
      .post('/api/auth/password/reset')
      .send({
        identifier: phone,
        otpCode: '123456',
        newPassword: NEW_PASSWORD,
        confirmNewPassword: NEW_PASSWORD,
      })
      .expect(200);

    await agent.post('/api/auth/login').send(loginBody(phone, NEW_PASSWORD)).expect(200);
    await createApiClient()
      .post('/api/auth/login')
      .send(loginBody(phone, PASSWORD))
      .expect(401);

    const revoked = await createApiClient()
      .post('/api/auth/refresh')
      .set('Cookie', originalCookie)
      .set('X-Refresh-Attempt-Id', 'attempt-key-0006')
      .expect(401);
    expect(revoked.body.code).toBe('SESSION_REVOKED');
  });

  it('changes the password for an authenticated user', async () => {
    const phone = '0912000011';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const agent = jsonAgent();

    const login = await agent.post('/api/auth/login').send(loginBody(phone, PASSWORD)).expect(200);
    const token = login.body.data.tokens.accessToken as string;
    const currentCookie = cookiePairOf(login);
    const otherDevice = await loginAs(phone, PASSWORD);

    await agent
      .post('/api/auth/password/change')
      .set('Authorization', bearer(token))
      .send({
        currentPassword: PASSWORD,
        newPassword: NEW_PASSWORD,
        confirmNewPassword: NEW_PASSWORD,
      })
      .expect(200);

    await createApiClient()
      .post('/api/auth/login')
      .send(loginBody(phone, NEW_PASSWORD))
      .expect(200);

    const revoked = await createApiClient()
      .post('/api/auth/refresh')
      .set('Cookie', otherDevice.cookie)
      .set('X-Refresh-Attempt-Id', 'attempt-key-0007')
      .expect(401);
    expect(revoked.body.code).toBe('SESSION_REVOKED');

    await createApiClient()
      .post('/api/auth/refresh')
      .set('Cookie', currentCookie)
      .set('X-Refresh-Attempt-Id', 'attempt-key-0008')
      .expect(200);
  });

  it('rejects a wrong current password with a business error', async () => {
    const phone = '0912000012';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const agent = jsonAgent();

    const login = await agent.post('/api/auth/login').send(loginBody(phone, PASSWORD)).expect(200);

    const response = await agent
      .post('/api/auth/password/change')
      .set('Authorization', bearer(login.body.data.tokens.accessToken as string))
      .send({
        currentPassword: 'wrong-password',
        newPassword: NEW_PASSWORD,
        confirmNewPassword: NEW_PASSWORD,
      })
      .expect(422);

    expect(response.body.code).toBe('PASSWORD_INCORRECT');
  });
});

describe('origin hardening', () => {
  it('blocks cross-site login attempts', async () => {
    const response = await createApiClient()
      .post('/api/auth/login')
      .set('Sec-Fetch-Site', 'cross-site')
      .send(loginBody('0912000013', PASSWORD))
      .expect(403);

    expect(response.body.code).toBe('FORBIDDEN');
  });

  it('blocks cross-site refresh attempts', async () => {
    const response = await createApiClient()
      .post('/api/auth/refresh')
      .set('Sec-Fetch-Site', 'cross-site')
      .set('X-Refresh-Attempt-Id', 'attempt-key-0005')
      .expect(403);

    expect(response.body.code).toBe('FORBIDDEN');
  });
});
