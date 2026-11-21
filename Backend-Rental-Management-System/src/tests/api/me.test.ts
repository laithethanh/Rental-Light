import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { env } from '../../config/env';
import { hashPassword } from '../../services/password.service';
import { hashOtpCode } from '../../utils/otp';
import { resetDatabase } from '../helpers/database';
import {
  createRoleAssignment,
  createUser,
  findRoleId,
  insertRow,
  toE164Phone,
  updateRow,
} from '../helpers/factories';
import { bearer, createApiClient, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';

let passwordHash: string;

const createOtp = (
  input: {
    target: string;
    channel: 'sms' | 'email';
    purpose: string;
    userId: number;
  },
  code = '123456',
) =>
  insertRow(sequelize, 'otp_codes', {
    userId: input.userId,
    target: input.target,
    channel: input.channel,
    purpose: input.purpose,
    codeHash: hashOtpCode(code, env.auth.otp.hashPepper),
    attempts: 0,
    expiresAt: new Date(Date.now() + env.auth.otp.ttlSeconds * 1000),
    consumedAt: null,
  });

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('GET /api/me', () => {
  it('returns 401 without a bearer token', async () => {
    const response = await createApiClient().get('/api/me').expect(401);

    expect(response.body.code).toBe('UNAUTHENTICATED');
  });

  it('returns the authenticated profile and its roles', async () => {
    const phone = '0913000001';
    const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    await createRoleAssignment(sequelize, {
      userId,
      roleId: await findRoleId(sequelize, 'tenant'),
      scopeType: 'self',
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .get('/api/me')
      .set('Authorization', bearer(accessToken))
      .expect(200);

    expect(response.body.data.user).toMatchObject({ id: userId, phone: '+84913000001' });
    expect(response.body.data.roles).toEqual([
      expect.objectContaining({ name: 'tenant', scopeType: 'self' }),
    ]);
  });

  it('rejects a malformed bearer token', async () => {
    const response = await createApiClient()
      .get('/api/me')
      .set('Authorization', 'Token abc')
      .expect(401);

    expect(response.body.code).toBe('UNAUTHENTICATED');
  });
});

describe('PATCH /api/me', () => {
  it('updates the full name and clears the avatar', async () => {
    const phone = '0913000002';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
      fullName: 'Old Name',
    });
    await sequelize.query("UPDATE users SET avatar = 'https://cdn.example.com/a.png' WHERE id = ?", {
      replacements: [userId],
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .patch('/api/me')
      .set('Authorization', bearer(accessToken))
      .send({ fullName: 'New Name', avatar: null })
      .expect(200);

    expect(response.body.data.user).toMatchObject({
      id: userId,
      fullName: 'New Name',
      avatar: null,
    });
  });

  it('rejects updates from a locked account without touching the row', async () => {
    const phone = '0913000017';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
      fullName: 'Locked Person',
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);
    await updateRow(sequelize, 'users', userId, { status: 'locked' });

    const response = await agent
      .patch('/api/me')
      .set('Authorization', bearer(accessToken))
      .send({ fullName: 'Hacked Name' })
      .expect(403);

    expect(response.body.code).toBe('ACCOUNT_NOT_ACTIVE');

    const rows = (await sequelize.query(
      'SELECT fullName, status FROM users WHERE id = ?',
      { replacements: [userId] },
    )) as unknown as [Array<{ fullName: string; status: string }>, unknown];

    expect(rows[0][0]).toMatchObject({ fullName: 'Locked Person', status: 'locked' });
  });

  it('requires at least one mutable field', async () => {
    const phone = '0913000003';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .patch('/api/me')
      .set('Authorization', bearer(accessToken))
      .send({})
      .expect(400);

    expect(response.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/me/permissions', () => {
  it('lists the effective permissions of the caller', async () => {
    const phone = '0913000004';
    const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    await createRoleAssignment(sequelize, {
      userId,
      roleId: await findRoleId(sequelize, 'admin'),
      scopeType: 'platform',
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .get('/api/me/permissions')
      .set('Authorization', bearer(accessToken))
      .expect(200);

    expect(Array.isArray(response.body.data.permissions)).toBe(true);
    expect(response.body.data.permissions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ scopeType: 'platform', code: expect.any(String) }),
      ]),
    );
  });
});

describe('/api/me/sessions', () => {
  it('lists open sessions and marks the current one', async () => {
    const phone = '0913000005';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const first = await loginAs(phone, PASSWORD);
    await loginAs(phone, PASSWORD);

    const response = await first.agent
      .get('/api/me/sessions')
      .set('Authorization', bearer(first.accessToken))
      .expect(200);

    expect(response.body.data.sessions).toHaveLength(2);
    expect(
      response.body.data.sessions.filter((session: { isCurrent: boolean }) => session.isCurrent),
    ).toHaveLength(1);
  });

  it('revokes another session of the same user', async () => {
    const phone = '0913000006';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const first = await loginAs(phone, PASSWORD);
    const second = await loginAs(phone, PASSWORD);

    const sessions = await first.agent
      .get('/api/me/sessions')
      .set('Authorization', bearer(first.accessToken))
      .expect(200);
    const other = sessions.body.data.sessions.find(
      (session: { isCurrent: boolean }) => !session.isCurrent,
    );

    const response = await first.agent
      .delete(`/api/me/sessions/${other.id as number}`)
      .set('Authorization', bearer(first.accessToken))
      .expect(200);

    expect(response.body.data.revoked).toBe(true);

    const refreshed = await createApiClient()
      .post('/api/auth/refresh')
      .set('Cookie', second.cookie)
      .set('X-Refresh-Attempt-Id', 'attempt-key-me-1')
      .expect(401);
    expect(refreshed.body.code).toBe('SESSION_REVOKED');
  });

  it('rejects invalid ids and foreign sessions', async () => {
    const phone = '0913000007';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const owner = await loginAs(phone, PASSWORD);

    const invalid = await owner.agent
      .delete('/api/me/sessions/abc')
      .set('Authorization', bearer(owner.accessToken))
      .expect(400);
    expect(invalid.body.code).toBe('VALIDATION_ERROR');

    const foreignPhone = '0913000008';
    await createUser(sequelize, { phone: toE164Phone(foreignPhone), password: passwordHash });
    const stranger = await loginAs(foreignPhone, PASSWORD);
    const sessions = await stranger.agent
      .get('/api/me/sessions')
      .set('Authorization', bearer(stranger.accessToken))
      .expect(200);

    const missing = await owner.agent
      .delete(`/api/me/sessions/${sessions.body.data.sessions[0].id as number}`)
      .set('Authorization', bearer(owner.accessToken))
      .expect(404);
    expect(missing.body.code).toBe('SESSION_NOT_FOUND');
  });
});

describe('contact change endpoints', () => {
  it('sends an OTP and stores the normalized target', async () => {
    const phone = '0913000015';
    const newPhone = '0913555555';
    const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .post('/api/me/contact/change/request-otp')
      .set('Authorization', bearer(accessToken))
      .send({ channel: 'sms', target: newPhone, currentPassword: PASSWORD })
      .expect(200);

    expect(response.body.data).toMatchObject({
      channel: 'sms',
      expiresIn: env.auth.otp.ttlSeconds,
      resendAfter: env.auth.otp.resendCooldownSeconds,
    });
    expect(response.body.data.targetMasked).toContain('*');

    const rows = (await sequelize.query(
      'SELECT userId, target, channel, purpose, consumedAt FROM otp_codes WHERE target = ?',
      { replacements: ['+84913555555'] },
    )) as unknown as [
      Array<{
        userId: number;
        target: string;
        channel: string;
        purpose: string;
        consumedAt: Date | null;
      }>,
      unknown,
    ];

    expect(rows[0]).toHaveLength(1);
    expect(rows[0][0]).toMatchObject({
      userId,
      target: '+84913555555',
      channel: 'sms',
      purpose: 'change_phone',
      consumedAt: null,
    });
  });

  it('confirms a new email with a valid OTP', async () => {
    const phone = '0913000016';
    const newEmail = 'new-contact@example.com';
    const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    await createOtp({
      target: newEmail,
      channel: 'email',
      purpose: 'change_email',
      userId,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .post('/api/me/contact/change/confirm')
      .set('Authorization', bearer(accessToken))
      .send({ channel: 'email', target: newEmail.toUpperCase(), otpCode: '123456' })
      .expect(200);

    expect(response.body.data.user).toMatchObject({ email: newEmail });

    const rows = (await sequelize.query(
      'SELECT email, emailVerifiedAt FROM users WHERE id = ?',
      { replacements: [userId] },
    )) as unknown as [Array<{ email: string; emailVerifiedAt: Date | null }>, unknown];
    expect(rows[0][0]?.email).toBe(newEmail);
    expect(rows[0][0]?.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('rejects the OTP request with a wrong password', async () => {
    const phone = '0913000009';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .post('/api/me/contact/change/request-otp')
      .set('Authorization', bearer(accessToken))
      .send({ channel: 'sms', target: '0913999999', currentPassword: 'wrong-pass' })
      .expect(422);

    expect(response.body.code).toBe('PASSWORD_INCORRECT');
  });

  it('rejects the current contact value as unchanged', async () => {
    const phone = '0913000010';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .post('/api/me/contact/change/request-otp')
      .set('Authorization', bearer(accessToken))
      .send({ channel: 'sms', target: phone, currentPassword: PASSWORD })
      .expect(422);

    expect(response.body.code).toBe('CONTACT_UNCHANGED');
  });

  it('confirms the new phone with a valid OTP', async () => {
    const phone = '0913000011';
    const newPhone = '0913111111';
    const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    await createOtp({
      target: '+84913111111',
      channel: 'sms',
      purpose: 'change_phone',
      userId,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .post('/api/me/contact/change/confirm')
      .set('Authorization', bearer(accessToken))
      .send({ channel: 'sms', target: newPhone, otpCode: '123456' })
      .expect(200);

    expect(response.body.data.user).toMatchObject({ phone: '+84913111111' });
  });

  it('rejects a wrong OTP on confirm', async () => {
    const phone = '0913000012';
    const newPhone = '0913222222';
    const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    await createOtp({
      target: '+84913222222',
      channel: 'sms',
      purpose: 'change_phone',
      userId,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .post('/api/me/contact/change/confirm')
      .set('Authorization', bearer(accessToken))
      .send({ channel: 'sms', target: newPhone, otpCode: '000000' })
      .expect(422);

    expect(response.body.code).toBe('OTP_INVALID');
  });
});

describe('DELETE /api/me', () => {
  it('rejects a wrong password', async () => {
    const phone = '0913000013';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .delete('/api/me')
      .set('Authorization', bearer(accessToken))
      .send({ currentPassword: 'wrong-pass' })
      .expect(422);

    expect(response.body.code).toBe('PASSWORD_INCORRECT');
  });

  it('anonymizes the account and clears the refresh cookie', async () => {
    const phone = '0913000014';
    const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .delete('/api/me')
      .set('Authorization', bearer(accessToken))
      .send({ currentPassword: PASSWORD })
      .expect(200);

    expect(String(response.headers['set-cookie'])).toMatch(/Expires=Thu, 01 Jan 1970/);

    const rows = (await sequelize.query('SELECT phone, fullName, status, deletedAt FROM users WHERE id = ?', {
      replacements: [userId],
    })) as unknown as [Array<Record<string, unknown>>, unknown];
    const user = rows[0][0];

    expect(user.phone).toBe(`del_${userId.toString(36)}`);
    expect(user.fullName).toBe('Tài khoản đã xóa');
    expect(user.status).toBe('locked');
    expect(user.deletedAt).toBeInstanceOf(Date);
  });
});
