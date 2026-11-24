import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';

const { uploadMock, destroyMock, publicIdMock } = vi.hoisted(() => {
  let counter = 0;
  return {
    uploadMock: vi.fn(),
    destroyMock: vi.fn(),
    publicIdMock: vi.fn((purpose: string) => `rms/test/${purpose}/public-id-${++counter}`),
  };
});

vi.mock('../../services/media/cloudinary.client', () => ({
  uploadToCloudinary: uploadMock,
  destroyCloudinaryAsset: destroyMock,
  buildCloudinaryPublicId: publicIdMock,
  buildMediaUrl: vi.fn(
    (media: { publicId: string; format: string }) =>
      `https://cdn.example.com/${media.publicId}.${media.format}`,
  ),
}));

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

let PNG_BUFFER: Buffer;
let passwordHash: string;
let assetCounter = 0;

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
  PNG_BUFFER = await sharp({
    create: {
      width: 32,
      height: 32,
      channels: 3,
      background: { r: 30, g: 90, b: 180 },
    },
  })
    .png()
    .toBuffer();
});

beforeEach(async () => {
  uploadMock.mockReset();
  destroyMock.mockReset();
  assetCounter = 0;
  uploadMock.mockImplementation(async () => {
    const next = ++assetCounter;
    return {
      asset_id: `test-asset-${next}`,
      public_id: `rms/test/avatar/test-asset-${next}`,
      bytes: 100,
      width: 512,
      height: 512,
      format: 'webp',
    };
  });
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
  it('updates the full name', async () => {
    const phone = '0913000002';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
      fullName: 'Old Name',
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .patch('/api/me')
      .set('Authorization', bearer(accessToken))
      .send({ fullName: 'New Name' })
      .expect(200);

    expect(response.body.data.user).toMatchObject({
      id: userId,
      fullName: 'New Name',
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

describe('/api/me/avatar', () => {
  const avatarState = async (userId: number) =>
    (await sequelize.query(
      `SELECT u.avatarMediaId, m.status, m.publicId
         FROM users u
         LEFT JOIN media_assets m ON m.id = u.avatarMediaId
        WHERE u.id = ?`,
      { replacements: [userId] },
    )) as unknown as [
      Array<{ avatarMediaId: number | null; status: string | null; publicId: string | null }>,
      unknown,
    ];

  it('uploads, processes and attaches an avatar', async () => {
    const phone = '0913000018';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .attach('file', PNG_BUFFER, { filename: 'avatar.png', contentType: 'image/png' })
      .expect(200);

    expect(response.body.data.user.avatar).toMatch(
      /^https:\/\/cdn\.example\.com\/.+\.webp$/,
    );
    expect(uploadMock).toHaveBeenCalledTimes(1);

    const [rows] = await avatarState(userId);
    expect(rows[0]).toMatchObject({
      status: 'attached',
      publicId: expect.stringMatching(/^rms\/test\/avatar\//),
    });
    expect(rows[0]?.avatarMediaId).not.toBeNull();
    expect(uploadMock.mock.calls[0][0].publicId).toBe(rows[0]?.publicId);
    expect(response.body.data.user.avatar).toContain(`${rows[0]?.publicId}.webp`);
  });

  it('deletes the previous avatar after replacing it', async () => {
    const phone = '0913000019';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .attach('file', PNG_BUFFER, { filename: 'first.png', contentType: 'image/png' })
      .expect(200);

    const [firstRows] = await avatarState(userId);
    const firstMediaId = firstRows[0]?.avatarMediaId;
    const firstPublicId = firstRows[0]?.publicId;
    expect(firstPublicId).toMatch(/^rms\/test\/avatar\//);

    await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .attach('file', PNG_BUFFER, { filename: 'second.png', contentType: 'image/png' })
      .expect(200);

    const [secondRows] = await avatarState(userId);
    expect(secondRows[0]?.avatarMediaId).not.toBe(firstMediaId);

    const [oldRows] = (await sequelize.query(
      'SELECT status FROM media_assets WHERE id = ?',
      { replacements: [firstMediaId] },
    )) as unknown as [Array<{ status: string }>, unknown];

    expect(oldRows[0]?.status).toBe('deleted');
    expect(destroyMock).toHaveBeenCalledTimes(1);
    expect(destroyMock).toHaveBeenCalledWith(
      expect.objectContaining({ publicId: firstPublicId }),
    );
  });

  it('deletes the avatar and is idempotent', async () => {
    const phone = '0913000020';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .attach('file', PNG_BUFFER, { filename: 'avatar.png', contentType: 'image/png' })
      .expect(200);

    const first = await agent
      .delete('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .expect(200);

    expect(first.body.data.user.avatar).toBeNull();

    const second = await agent
      .delete('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .expect(200);

    expect(second.body.data.user.avatar).toBeNull();

    const [rows] = await avatarState(userId);
    expect(rows[0]?.avatarMediaId).toBeNull();
  });

  it('rejects uploads from a locked account before processing the image', async () => {
    const phone = '0913000025';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);
    await updateRow(sequelize, 'users', userId, { status: 'locked' });

    const response = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .attach('file', PNG_BUFFER, { filename: 'avatar.png', contentType: 'image/png' })
      .expect(403);

    expect(response.body.code).toBe('ACCOUNT_NOT_ACTIVE');
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it('requires a file', async () => {
    const phone = '0913000021';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .expect(400);

    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unsupported file types', async () => {
    const phone = '0913000022';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .attach('file', Buffer.from('not an image'), {
        filename: 'avatar.txt',
        contentType: 'text/plain',
      })
      .expect(415);

    expect(response.body.code).toBe('UPLOAD_TYPE_NOT_ALLOWED');
  });

  it('rejects extra text fields in the multipart request', async () => {
    const phone = '0913000024';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .field('extra', 'unexpected')
      .attach('file', PNG_BUFFER, { filename: 'avatar.png', contentType: 'image/png' })
      .expect(400);

    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('rejects files larger than the input limit', async () => {
    const phone = '0913000023';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .attach('file', Buffer.alloc(env.upload.maxInputBytes + 1, 0), {
        filename: 'huge.png',
        contentType: 'image/png',
      })
      .expect(413);

    expect(response.body.code).toBe('UPLOAD_TOO_LARGE');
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

  it('marks avatar and identity media for deletion inside the account deletion transaction', async () => {
    const phone = '0913000027';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });

    const avatarPublicId = `rms/test/avatar/delete-${userId}`;
    const frontPublicId = `rms/test/kyc/delete-front-${userId}`;
    const backPublicId = `rms/test/kyc/delete-back-${userId}`;

    const mediaInput = (publicId: string, purpose: 'avatar' | 'kyc') => ({
      publicId,
      assetId: `asset-${publicId}`,
      resourceType: 'image',
      deliveryType: 'upload',
      format: 'webp',
      mimeType: 'image/webp',
      bytes: 1000,
      width: 512,
      height: 512,
      sha256: 'a'.repeat(64),
      purpose,
      status: 'attached',
      uploadedBy: userId,
      attachedAt: new Date(),
    });

    const avatarId = await insertRow(sequelize, 'media_assets', mediaInput(avatarPublicId, 'avatar'));
    const frontId = await insertRow(sequelize, 'media_assets', mediaInput(frontPublicId, 'kyc'));
    const backId = await insertRow(sequelize, 'media_assets', mediaInput(backPublicId, 'kyc'));

    await updateRow(sequelize, 'users', userId, { avatarMediaId: avatarId });
    await insertRow(sequelize, 'user_identities', {
      userId,
      idCardFrontMediaId: frontId,
      idCardBackMediaId: backId,
    });

    destroyMock.mockImplementation(async (media: { publicId: string }) => {
      if (media.publicId === frontPublicId) {
        throw new Error('Cloudinary temporarily unavailable');
      }
    });

    const { agent, accessToken } = await loginAs(phone, PASSWORD);
    await agent
      .delete('/api/me')
      .set('Authorization', bearer(accessToken))
      .send({ currentPassword: PASSWORD })
      .expect(200);

    expect(destroyMock).toHaveBeenCalledTimes(3);

    const rows = (await sequelize.query(
      'SELECT publicId, status FROM media_assets WHERE id IN (?, ?, ?)',
      { replacements: [avatarId, frontId, backId] },
    )) as unknown as [Array<{ publicId: string; status: string }>, unknown];
    const statuses = Object.fromEntries(rows[0].map((row) => [row.publicId, row.status]));

    expect(statuses[avatarPublicId]).toBe('deleted');
    expect(statuses[backPublicId]).toBe('deleted');
    expect(statuses[frontPublicId]).toBe('delete_pending');
  });
});
