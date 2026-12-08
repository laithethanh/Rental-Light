import type { Request } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaAssetAttributes } from '../../models/media.models';

const mocks = vi.hoisted(() => ({
  mediaFindByPk: vi.fn(),
  mediaFindOne: vi.fn(),
  paymentFindOne: vi.fn(),
  contractFindOne: vi.fn(),
  handoverItemFindOne: vi.fn(),
  handoverRecordFindByPk: vi.fn(),
  usageFindOne: vi.fn(),
  maintenanceImageFindOne: vi.fn(),
  messageFindOne: vi.fn(),
  identityFindOne: vi.fn(),
  occupantFindOne: vi.fn(),
  getScope: vi.fn(),
  matching: vi.fn(),
  granted: vi.fn(),
  buildUrl: vi.fn(),
}));

vi.mock('../../config/env', () => ({
  env: {
    upload: {
      maxImageBytes: 8_388_608,
      maxDocumentBytes: 20_971_520,
      maxStoredBytes: 26_214_400,
      signedUrlTtlSeconds: 600,
    },
    cloudinary: { folderPrefix: 'rms/test' },
  },
}));

vi.mock('../../models', () => ({
  MediaAsset: {
    findByPk: mocks.mediaFindByPk,
    findOne: mocks.mediaFindOne,
  },
  Payment: { findOne: mocks.paymentFindOne },
  Contract: { findOne: mocks.contractFindOne },
  HandoverItem: { findOne: mocks.handoverItemFindOne },
  HandoverRecord: { findByPk: mocks.handoverRecordFindByPk },
  ElectricWaterUsage: { findOne: mocks.usageFindOne },
  MaintenanceImage: { findOne: mocks.maintenanceImageFindOne },
  Message: { findOne: mocks.messageFindOne },
  UserIdentity: { findOne: mocks.identityFindOne },
  ContractOccupant: { findOne: mocks.occupantFindOne },
}));

vi.mock('../../services/resourceScope.service', () => ({
  getResourceScope: mocks.getScope,
}));

vi.mock('../../middleware/permissionPolicy', () => ({
  matchingPermissionGrants: mocks.matching,
  isPermissionGranted: mocks.granted,
}));

vi.mock('../../services/media/cloudinary.client', () => ({
  buildMediaUrlWithExpiry: mocks.buildUrl,
}));

import { getFileAccessUrl } from '../../services/uploads/fileAccess.service';

const media = (overrides: Partial<MediaAssetAttributes> = {}): MediaAssetAttributes => ({
  id: 10,
  publicId: 'rms/test/public/avatar/2026/file',
  assetId: null,
  resourceType: 'image',
  deliveryType: 'upload',
  format: 'png',
  mimeType: 'image/png',
  bytes: 1024,
  width: 512,
  height: 512,
  sha256: null,
  purpose: 'avatar',
  status: 'uploaded',
  uploadedBy: 7,
  errorMessage: null,
  attachedAt: null,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const request = (userId = 7, permissions: unknown[] = []): Request =>
  ({ rbac: { userId, permissions } }) as unknown as Request;

const scope = {
  houseId: 3,
  ownerUserIds: [1],
  subjectUserIds: [2],
};

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.buildUrl.mockReturnValue({
    url: 'https://cdn.example.com/file.png',
    expiresAt: null,
  });
  mocks.matching.mockReturnValue([{ code: 'payment:view', scopeType: 'self' }]);
  mocks.granted.mockReturnValue(true);
  mocks.getScope.mockResolvedValue(scope);
});

describe('getFileAccessUrl', () => {
  it('requires an RBAC snapshot', async () => {
    await expect(getFileAccessUrl({} as Request, { mediaId: 10 })).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });

  it('returns FILE_NOT_FOUND for missing or unfinished media', async () => {
    mocks.mediaFindByPk.mockResolvedValueOnce(null);
    await expect(
      getFileAccessUrl(request(), { mediaId: 10 }),
    ).rejects.toMatchObject({ code: 'FILE_NOT_FOUND' });

    mocks.mediaFindByPk.mockResolvedValueOnce(media({ status: 'pending' }));
    await expect(
      getFileAccessUrl(request(), { mediaId: 10 }),
    ).rejects.toMatchObject({ code: 'FILE_NOT_FOUND' });
  });

  it('serves public files without permission checks', async () => {
    mocks.mediaFindByPk.mockResolvedValue(media({ uploadedBy: 99 }));

    await expect(getFileAccessUrl(request(7), { mediaId: 10 })).resolves.toMatchObject({
      mediaId: 10,
      objectKey: 'rms/test/public/avatar/2026/file.png',
      url: 'https://cdn.example.com/file.png',
      expiresAt: null,
    });
  });

  it('looks up a public key with and without its extension', async () => {
    mocks.mediaFindOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(media({ uploadedBy: 99 }));

    await expect(
      getFileAccessUrl(request(7), { key: 'rms/test/public/avatar/2026/file.png' }),
    ).resolves.toMatchObject({ mediaId: 10 });
    expect(mocks.mediaFindOne).toHaveBeenNthCalledWith(1, {
      where: { publicId: 'rms/test/public/avatar/2026/file' },
    });
    expect(mocks.mediaFindOne).toHaveBeenNthCalledWith(2, {
      where: { publicId: 'rms/test/public/avatar/2026/file.png' },
    });
  });

  it('rejects media whose stored visibility disagrees with the purpose', async () => {
    mocks.mediaFindByPk.mockResolvedValue(
      media({
        purpose: 'payment_proof',
        deliveryType: 'upload',
        resourceType: 'image',
        format: 'png',
        mimeType: 'image/png',
        uploadedBy: 9,
      }),
    );

    await expect(
      getFileAccessUrl(request(9), { mediaId: 10 }),
    ).rejects.toMatchObject({ code: 'FILE_NOT_FOUND' });
  });

  it('lets the uploader read a private file', async () => {
    mocks.mediaFindByPk.mockResolvedValue(
      media({
        purpose: 'payment_proof',
        deliveryType: 'authenticated',
        resourceType: 'raw',
        format: 'pdf',
        uploadedBy: 7,
      }),
    );

    await expect(getFileAccessUrl(request(7), { mediaId: 10 })).resolves.toMatchObject({
      mediaId: 10,
      expiresAt: null,
    });
    expect(mocks.granted).not.toHaveBeenCalled();
  });

  it('rechecks resource scope for the uploader after the file is attached', async () => {
    mocks.mediaFindByPk.mockResolvedValue(
      media({
        purpose: 'payment_proof',
        deliveryType: 'authenticated',
        resourceType: 'raw',
        format: 'pdf',
        status: 'attached',
        uploadedBy: 7,
      }),
    );
    mocks.paymentFindOne.mockResolvedValue({ id: 55 });
    mocks.granted.mockReturnValue(false);

    await expect(
      getFileAccessUrl(request(7), { mediaId: 10 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mocks.granted).toHaveBeenCalled();
  });

  it('checks the resource scope and permission for other users', async () => {
    mocks.mediaFindByPk.mockResolvedValue(
      media({
        purpose: 'payment_proof',
        deliveryType: 'authenticated',
        resourceType: 'raw',
        format: 'pdf',
        uploadedBy: 7,
      }),
    );
    mocks.paymentFindOne.mockResolvedValue({ id: 55 });

    await expect(getFileAccessUrl(request(8), { mediaId: 10 })).resolves.toMatchObject({
      mediaId: 10,
    });
    expect(mocks.paymentFindOne).toHaveBeenCalledWith({
      where: { proofImageMediaId: 10 },
      attributes: ['id'],
    });
    expect(mocks.getScope).toHaveBeenCalledWith(expect.anything(), 'payment', 55);
    expect(mocks.granted).toHaveBeenCalled();
  });

  it('rejects private files when permission is not granted', async () => {
    mocks.mediaFindByPk.mockResolvedValue(
      media({
        purpose: 'payment_proof',
        deliveryType: 'authenticated',
        resourceType: 'raw',
        format: 'pdf',
        uploadedBy: 7,
      }),
    );
    mocks.paymentFindOne.mockResolvedValue(null);
    mocks.granted.mockReturnValue(false);

    await expect(
      getFileAccessUrl(request(8), { mediaId: 10 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('resolves contract, handover, meter, maintenance and chat scopes', async () => {
    const runs: Array<{ setup: () => void; purpose: MediaAssetAttributes['purpose'] }> = [
      {
        purpose: 'contract_pdf',
        setup: () => {
          mocks.contractFindOne.mockResolvedValue({ id: 21 });
        },
      },
      {
        purpose: 'handover',
        setup: () => {
          mocks.handoverItemFindOne.mockResolvedValue({ handoverId: 31 });
          mocks.handoverRecordFindByPk.mockResolvedValue({ id: 31, contractId: 21 });
        },
      },
      {
        purpose: 'meter_reading',
        setup: () => {
          mocks.usageFindOne.mockResolvedValue({ id: 41 });
        },
      },
      {
        purpose: 'maintenance',
        setup: () => {
          mocks.maintenanceImageFindOne.mockResolvedValue({ requestId: 51 });
        },
      },
      {
        purpose: 'chat_attachment',
        setup: () => {
          mocks.messageFindOne.mockResolvedValue({ conversationId: 61 });
        },
      },
    ];

    for (const run of runs) {
      Object.values(mocks).forEach((mock) => {
        if (mock !== mocks.mediaFindByPk) {
          mock.mockReset();
        }
      });
      mocks.buildUrl.mockReturnValue({ url: 'https://cdn.example.com/x', expiresAt: null });
      mocks.matching.mockReturnValue([{ code: 'x', scopeType: 'self' }]);
      mocks.granted.mockReturnValue(true);
      mocks.getScope.mockResolvedValue(scope);
      run.setup();
      mocks.mediaFindByPk.mockResolvedValue(
        media({
          purpose: run.purpose,
          deliveryType: 'authenticated',
          uploadedBy: 7,
        }),
      );

      await expect(
        getFileAccessUrl(request(8), { mediaId: 10 }),
      ).resolves.toMatchObject({ mediaId: 10 });
    }
  });

  it('resolves KYC identity and occupant scopes', async () => {
    mocks.mediaFindByPk.mockResolvedValue(
      media({ purpose: 'kyc', deliveryType: 'authenticated', uploadedBy: 7 }),
    );
    mocks.identityFindOne.mockResolvedValueOnce({ userId: 8 });
    mocks.occupantFindOne.mockResolvedValueOnce({ contractId: 21, userId: 8 });

    await expect(getFileAccessUrl(request(8), { mediaId: 10 })).resolves.toMatchObject({
      mediaId: 10,
    });

    mocks.identityFindOne.mockResolvedValueOnce(null);
    mocks.occupantFindOne.mockResolvedValueOnce({ contractId: 21, userId: 8 });
    await expect(getFileAccessUrl(request(8), { mediaId: 10 })).resolves.toMatchObject({
      mediaId: 10,
    });
  });
});
