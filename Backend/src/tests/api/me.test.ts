import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { destroyMock, mediaUrl } = vi.hoisted(() => ({
  destroyMock: vi.fn(),
  mediaUrl: (media: { publicId: string; format: string }): string =>
    `https://cdn.example.com/${media.publicId}.${media.format}`,
}));

vi.mock('../../services/media/cloudinary.client', () => ({
  uploadToCloudinary: vi.fn(),
  destroyCloudinaryAsset: destroyMock,
  buildCloudinaryPublicId: vi.fn(() => 'rms/test/avatar/public-id'),
  buildMediaUrl: vi.fn(mediaUrl),
  buildMediaUrlWithExpiry: vi.fn((media: { publicId: string; format: string }) => ({
    url: mediaUrl(media),
    expiresAt: null,
  })),
  createSignedUploadParams: vi.fn(),
  getCloudinaryResource: vi.fn(),
  fetchRemoteHead: vi.fn(),
  downloadCloudinaryAssetToTemp: vi.fn(),
}));

import { sequelize } from '../../config/database';
import { env } from '../../config/env';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import {
  createRoleAssignment,
  createUser,
  findRoleId,
  insertRow,
  toE164Phone,
  updateRow,
} from '../helpers/factories';
import { createTestOtp, getTestOtp } from '../helpers/otp';
import { bearer, createApiClient, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';

let passwordHash: string;
let assetCounter = 0;

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  destroyMock.mockReset();
  assetCounter = 0;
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

  const createAvatarMedia = async (
    userId: number,
    overrides: Record<string, unknown> = {},
  ): Promise<number> => {
    const suffix = ++assetCounter;

    return insertRow(sequelize, 'media_assets', {
      publicId: `rms/test/avatar/avatar-${suffix}`,
      assetId: null,
      resourceType: 'image',
      deliveryType: 'upload',
      format: 'webp',
      mimeType: 'image/webp',
      bytes: 128,
      width: 512,
      height: 512,
      sha256: null,
      purpose: 'avatar',
      status: 'uploaded',
      uploadedBy: userId,
      errorMessage: null,
      attachedAt: null,
      deletedAt: null,
      ...overrides,
    });
  };

  it('attaches an uploaded avatar by media id', async () => {
    const phone = '0913000018';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);
    const mediaId = await createAvatarMedia(userId);

    const response = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({ mediaId })
      .expect(200);

    expect(response.body.data.user.avatar).toMatch(
      /^https:\/\/cdn\.example\.com\/.+\.webp$/,
    );

    const [rows] = await avatarState(userId);
    expect(rows[0]).toMatchObject({
      avatarMediaId: mediaId,
      status: 'attached',
      publicId: expect.stringMatching(/^rms\/test\/avatar\//),
    });
    expect(response.body.data.user.avatar).toContain(`${rows[0]?.publicId}.webp`);
  });

  it('deletes the previous avatar after replacing it', async () => {
    const phone = '0913000019';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);
    const firstMediaId = await createAvatarMedia(userId);

    await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({ mediaId: firstMediaId })
      .expect(200);

    const [firstRows] = await avatarState(userId);
    const firstPublicId = firstRows[0]?.publicId;
    const secondMediaId = await createAvatarMedia(userId);

    await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({ mediaId: secondMediaId })
      .expect(200);

    const [secondRows] = await avatarState(userId);
    expect(secondRows[0]?.avatarMediaId).toBe(secondMediaId);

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

  it('attaches the same avatar idempotently', async () => {
    const phone = '0913000019';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);
    const mediaId = await createAvatarMedia(userId);

    await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({ mediaId })
      .expect(200);

    const response = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({ mediaId })
      .expect(200);

    expect(response.body.data.user.avatar).toContain('.webp');
    expect(destroyMock).not.toHaveBeenCalled();

    const [rows] = await avatarState(userId);
    expect(rows[0]?.avatarMediaId).toBe(mediaId);
  });

  it('deletes the avatar and is idempotent', async () => {
    const phone = '0913000020';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);
    const mediaId = await createAvatarMedia(userId);

    await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({ mediaId })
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

  it('rejects attaching from a locked account', async () => {
    const phone = '0913000025';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);
    const mediaId = await createAvatarMedia(userId);
    await updateRow(sequelize, 'users', userId, { status: 'locked' });

    const response = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({ mediaId })
      .expect(403);

    expect(response.body.code).toBe('ACCOUNT_NOT_ACTIVE');

    const [mediaRows] = (await sequelize.query(
      'SELECT status FROM media_assets WHERE id = ?',
      { replacements: [mediaId] },
    )) as unknown as [Array<{ status: string }>, unknown];

    expect(mediaRows[0]?.status).toBe('uploaded');
  });

  it('validates the media id and ownership', async () => {
    const phone = '0913000021';
    const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const invalid = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({})
      .expect(400);
    expect(invalid.body.code).toBe('VALIDATION_ERROR');

    const missing = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({ mediaId: 999_999 })
      .expect(422);
    expect(missing.body.code).toBe('UPLOAD_NOT_FOUND');

    const strangerPhone = '0913000022';
    const strangerId = await createUser(sequelize, {
      phone: toE164Phone(strangerPhone),
      password: passwordHash,
    });
    const foreignMediaId = await createAvatarMedia(strangerId);

    const foreign = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({ mediaId: foreignMediaId })
      .expect(403);
    expect(foreign.body.code).toBe('FORBIDDEN');

    const wrongPurposeId = await createAvatarMedia(userId, { purpose: 'house' });
    const wrongPurpose = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({ mediaId: wrongPurposeId })
      .expect(422);
    expect(wrongPurpose.body.code).toBe('UPLOAD_CONTENT_MISMATCH');

    const pendingId = await createAvatarMedia(userId, { status: 'pending' });
    const pending = await agent
      .put('/api/me/avatar')
      .set('Authorization', bearer(accessToken))
      .send({ mediaId: pendingId })
      .expect(409);
    expect(pending.body.code).toBe('STATE_CONFLICT');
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

    const challenge = await getTestOtp({
      userId,
      target: '+84913555555',
      channel: 'sms',
      purpose: 'change_phone',
    });
    expect(challenge).toMatchObject({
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
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      email: null,
      password: passwordHash,
    });
    await createTestOtp({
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
    await createTestOtp({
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
    await createTestOtp({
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

  it('rejects changing an unverified contact', async () => {
    const phone = '0913000017';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    await updateRow(sequelize, 'users', userId, { phoneVerifiedAt: null });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .post('/api/me/contact/change/request-otp')
      .set('Authorization', bearer(accessToken))
      .send({ channel: 'sms', target: '0913555555', currentPassword: PASSWORD })
      .expect(422);

    expect(response.body.code).toBe('PHONE_NOT_VERIFIED');
  });

  it('verifies the current email with an OTP', async () => {
    const phone = '0913000018';
    const email = 'verify-contact@example.com';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      email,
      password: passwordHash,
      emailVerifiedAt: null,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const request = await agent
      .post('/api/me/contact/verify/request-otp')
      .set('Authorization', bearer(accessToken))
      .send({ channel: 'email' })
      .expect(200);

    expect(request.body.data).toMatchObject({ channel: 'email' });

    await createTestOtp({
      target: email,
      channel: 'email',
      purpose: 'verify_email',
      userId,
    });

    const response = await agent
      .post('/api/me/contact/verify/confirm')
      .set('Authorization', bearer(accessToken))
      .send({ channel: 'email', otpCode: '123456' })
      .expect(200);

    expect(response.body.data.user.emailVerifiedAt).toEqual(expect.any(String));

    const rows = (await sequelize.query(
      'SELECT emailVerifiedAt FROM users WHERE id = ?',
      { replacements: [userId] },
    )) as unknown as [Array<{ emailVerifiedAt: Date | null }>, unknown];
    expect(rows[0][0]?.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('lets the user correct a mistyped email while verifying it', async () => {
    const phone = '0913000028';
    const correctedEmail = 'corrected-contact@example.com';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      email: 'typo-contact@example.com',
      password: passwordHash,
      emailVerifiedAt: null,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const request = await agent
      .post('/api/me/contact/verify/request-otp')
      .set('Authorization', bearer(accessToken))
      .send({
        channel: 'email',
        target: correctedEmail,
        currentPassword: PASSWORD,
      })
      .expect(200);

    expect(request.body.data).toMatchObject({ channel: 'email' });

    await createTestOtp({
      target: correctedEmail,
      channel: 'email',
      purpose: 'verify_email',
      userId,
    });

    const response = await agent
      .post('/api/me/contact/verify/confirm')
      .set('Authorization', bearer(accessToken))
      .send({ channel: 'email', target: correctedEmail, otpCode: '123456' })
      .expect(200);

    expect(response.body.data.user).toMatchObject({ email: correctedEmail });

    const rows = (await sequelize.query(
      'SELECT email, emailVerifiedAt FROM users WHERE id = ?',
      { replacements: [userId] },
    )) as unknown as [
      Array<{ email: string; emailVerifiedAt: Date | null }>,
      unknown,
    ];
    expect(rows[0][0]?.email).toBe(correctedEmail);
    expect(rows[0][0]?.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('requires a password when the verification target is changed', async () => {
    const phone = '0913000029';
    await createUser(sequelize, {
      phone: toE164Phone(phone),
      email: 'typo-contact@example.com',
      password: passwordHash,
      emailVerifiedAt: null,
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .post('/api/me/contact/verify/request-otp')
      .set('Authorization', bearer(accessToken))
      .send({ channel: 'email', target: 'corrected-contact@example.com' })
      .expect(400);

    expect(response.body.code).toBe('VALIDATION_ERROR');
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
