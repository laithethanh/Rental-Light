import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  signedUpload: vi.fn(),
  resource: vi.fn(),
  head: vi.fn(),
  buildUrl: vi.fn(),
  destroy: vi.fn(),
  download: vi.fn(),
}));

vi.mock('../../services/media/cloudinary.client', () => ({
  uploadToCloudinary: mocks.upload,
  destroyCloudinaryAsset: mocks.destroy,
  buildCloudinaryPublicId: vi.fn(() => 'rms/test/avatar/public-id'),
  buildMediaUrl: vi.fn(() => 'https://cdn.example.com/file.png'),
  buildMediaUrlWithExpiry: mocks.buildUrl,
  createSignedUploadParams: mocks.signedUpload,
  getCloudinaryResource: mocks.resource,
  fetchRemoteHead: mocks.head,
  downloadCloudinaryAssetToTemp: mocks.download,
}));

import { sequelize } from '../../config/database';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import {
  createRoleAssignment,
  createUser,
  findRoleId,
  insertRow,
  toE164Phone,
} from '../helpers/factories';
import { bearer, createApiClient, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

let passwordHash: string;

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  mocks.upload.mockReset();
  mocks.signedUpload.mockReset();
  mocks.resource.mockReset();
  mocks.head.mockReset();
  mocks.buildUrl.mockReset();
  mocks.destroy.mockReset();
  mocks.download.mockReset();
  mocks.signedUpload.mockReturnValue({
    url: 'https://api.cloudinary.com/v1_1/test/image/upload',
    params: { public_id: 'signed-public-id', signature: 'sig', api_key: 'key' },
  });
  mocks.buildUrl.mockReturnValue({
    url: 'https://cdn.example.com/file.png',
    expiresAt: null,
  });
  mocks.head.mockResolvedValue(PNG_HEADER);
  mocks.upload.mockImplementation(async (input: { publicId: string; format?: string }) => ({
    asset_id: 'asset-1',
    public_id: input.publicId,
    bytes: 2048,
    width: null,
    height: null,
    format: input.format ?? 'pdf',
  }));
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

const createActiveTenant = async (phone: string): Promise<{ userId: number; token: string }> => {
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
  });
  const { accessToken } = await loginAs(phone, PASSWORD);

  return { userId, token: accessToken };
};

const createActiveLandlord = async (
  phone: string,
): Promise<{ userId: number; token: string }> => {
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
  });
  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, 'landlord_manager'),
    scopeType: 'self',
  });
  const { accessToken } = await loginAs(phone, PASSWORD);

  return { userId, token: accessToken };
};

describe('POST /api/uploads/presign', () => {
  it('returns signed params and creates a pending media row', async () => {
    const { userId, token } = await createActiveTenant('0913100001');

    const response = await createApiClient()
      .post('/api/uploads/presign')
      .set('Authorization', bearer(token))
      .send({
        purpose: 'avatar',
        fileName: 'avatar.png',
        mimeType: 'image/png',
        size: 1024,
      })
      .expect(200);

    expect(response.body.data).toMatchObject({
      purpose: 'avatar',
      resourceType: 'image',
      deliveryType: 'upload',
      maxBytes: 8_388_608,
    });
    expect(response.body.data.objectKey).toMatch(
      /^rms\/test\/public\/avatar\/\d{4}\/[0-9a-f-]+\.png$/,
    );

    const [rows] = await sequelize.query(
      'SELECT status, uploadedBy, purpose FROM media_assets WHERE id = ?',
      { replacements: [response.body.data.mediaId] },
    );
    expect(rows[0]).toMatchObject({
      status: 'pending',
      uploadedBy: userId,
      purpose: 'avatar',
    });
  });

  it('rejects files above the policy limit', async () => {
    const { token } = await createActiveTenant('0913100002');

    const response = await createApiClient()
      .post('/api/uploads/presign')
      .set('Authorization', bearer(token))
      .send({
        purpose: 'avatar',
        fileName: 'avatar.png',
        mimeType: 'image/png',
        size: 8_388_609,
      })
      .expect(413);

    expect(response.body.code).toBe('UPLOAD_TOO_LARGE');
  });

  it('rejects purposes the caller cannot manage', async () => {
    const { token } = await createActiveTenant('0913100007');

    const response = await createApiClient()
      .post('/api/uploads/presign')
      .set('Authorization', bearer(token))
      .send({
        purpose: 'app_logo',
        fileName: 'logo.png',
        mimeType: 'image/png',
        size: 1024,
      })
      .expect(403);

    expect(response.body.code).toBe('FORBIDDEN');
  });
});

describe('POST /api/uploads/complete', () => {
  it('verifies an image and marks it uploaded', async () => {
    const { userId, token } = await createActiveTenant('0913100003');
    const publicId = 'rms/test/public/avatar/2026/file';
    const mediaId = await insertRow(sequelize, 'media_assets', {
      publicId,
      resourceType: 'image',
      deliveryType: 'upload',
      format: 'png',
      mimeType: 'image/png',
      bytes: 1024,
      purpose: 'avatar',
      status: 'pending',
      uploadedBy: userId,
    });
    mocks.resource.mockResolvedValue({
      public_id: publicId,
      asset_id: 'asset-1',
      bytes: 2048,
      format: 'png',
      resource_type: 'image',
      type: 'upload',
    });

    const response = await createApiClient()
      .post('/api/uploads/complete')
      .set('Authorization', bearer(token))
      .send({ mediaId })
      .expect(200);

    expect(response.body.data).toMatchObject({
      mediaId,
      status: 'uploaded',
      bytes: 2048,
      mimeType: 'image/png',
    });
  });
});

describe('POST /api/uploads/proxy/:purpose', () => {
  it('uploads a PDF through the backend as a Cloudinary image', async () => {
    const { userId, token } = await createActiveLandlord('0913100006');

    const response = await createApiClient()
      .post('/api/uploads/proxy/contract_pdf')
      .set('Authorization', bearer(token))
      .attach('file', Buffer.from('%PDF-1.7\ncontract'), {
        filename: 'contract.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    expect(response.body.data).toMatchObject({
      purpose: 'contract_pdf',
      resourceType: 'image',
      format: 'pdf',
      mimeType: 'application/pdf',
      status: 'uploaded',
    });

    const [rows] = await sequelize.query(
      'SELECT resourceType, status, purpose, format, uploadedBy FROM media_assets WHERE id = ?',
      { replacements: [response.body.data.mediaId] },
    );
    expect(rows[0]).toMatchObject({
      resourceType: 'image',
      status: 'uploaded',
      purpose: 'contract_pdf',
      format: 'pdf',
      uploadedBy: userId,
    });
  });

  it('rejects a file whose content does not match its MIME type', async () => {
    const { token } = await createActiveLandlord('0913100008');

    const response = await createApiClient()
      .post('/api/uploads/proxy/contract_pdf')
      .set('Authorization', bearer(token))
      .attach('file', Buffer.from('not a pdf'), {
        filename: 'contract.pdf',
        contentType: 'application/pdf',
      })
      .expect(415);

    expect(response.body.code).toBe('UPLOAD_TYPE_NOT_ALLOWED');
  });

  it('rejects proxy uploads for unauthorized purposes', async () => {
    const { token } = await createActiveTenant('0913100009');

    const response = await createApiClient()
      .post('/api/uploads/proxy/app_logo')
      .set('Authorization', bearer(token))
      .expect(403);

    expect(response.body.code).toBe('FORBIDDEN');
  });
});

describe('GET /api/files/signed-url', () => {
  it('serves public files and lets the owner read their private file', async () => {
    const owner = await createActiveTenant('0913100004');
    const stranger = await createActiveTenant('0913100005');
    const publicMediaId = await insertRow(sequelize, 'media_assets', {
      publicId: 'rms/test/public/avatar/2026/public',
      resourceType: 'image',
      deliveryType: 'upload',
      format: 'png',
      mimeType: 'image/png',
      bytes: 1024,
      purpose: 'avatar',
      status: 'uploaded',
      uploadedBy: owner.userId,
    });
    const privateMediaId = await insertRow(sequelize, 'media_assets', {
      publicId: 'rms/test/private/payment_proof/1/2026/proof',
      resourceType: 'image',
      deliveryType: 'authenticated',
      format: 'pdf',
      mimeType: 'application/pdf',
      bytes: 2048,
      purpose: 'payment_proof',
      status: 'uploaded',
      uploadedBy: owner.userId,
    });
    mocks.buildUrl.mockReturnValue({
      url: 'https://api.cloudinary.com/download?signature=x',
      expiresAt: '2026-01-01T00:10:00.000Z',
    });

    await createApiClient()
      .get(`/api/files/signed-url?mediaId=${publicMediaId}`)
      .set('Authorization', bearer(stranger.token))
      .expect(200);

    await createApiClient()
      .get(`/api/files/signed-url?mediaId=${privateMediaId}`)
      .set('Authorization', bearer(owner.token))
      .expect(200);

    const denied = await createApiClient()
      .get(`/api/files/signed-url?mediaId=${privateMediaId}`)
      .set('Authorization', bearer(stranger.token))
      .expect(403);
    expect(denied.body.code).toBe('FORBIDDEN');
  });

  it('lets users read their own attached identity card images', async () => {
    const owner = await createActiveTenant('0913100014');
    const stranger = await createActiveTenant('0913100015');
    const makeKycMedia = async (side: 'front' | 'back') =>
      insertRow(sequelize, 'media_assets', {
        publicId: `rms/test/private/kyc/${owner.userId}/${side}`,
        assetId: `kyc-asset-${owner.userId}-${side}`,
        resourceType: 'image',
        deliveryType: 'authenticated',
        format: 'jpg',
        mimeType: 'image/jpeg',
        bytes: 2048,
        purpose: 'kyc',
        status: 'attached',
        uploadedBy: owner.userId,
        attachedAt: new Date(),
      });
    const frontMediaId = await makeKycMedia('front');
    const backMediaId = await makeKycMedia('back');

    await insertRow(sequelize, 'user_identities', {
      userId: owner.userId,
      idCardFrontMediaId: frontMediaId,
      idCardBackMediaId: backMediaId,
    });

    await createApiClient()
      .get(`/api/files/signed-url?mediaId=${frontMediaId}`)
      .set('Authorization', bearer(owner.token))
      .expect(200);

    const denied = await createApiClient()
      .get(`/api/files/signed-url?mediaId=${frontMediaId}`)
      .set('Authorization', bearer(stranger.token))
      .expect(403);

    expect(denied.body.code).toBe('FORBIDDEN');
  });
});
