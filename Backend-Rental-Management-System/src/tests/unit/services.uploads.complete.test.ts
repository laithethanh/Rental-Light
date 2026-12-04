import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaAssetAttributes } from '../../models/media.models';

const mocks = vi.hoisted(() => ({
  findByPk: vi.fn(),
  update: vi.fn(),
  resource: vi.fn(),
  download: vi.fn(),
  scan: vi.fn(),
  queueDeletion: vi.fn(),
  buildUrl: vi.fn(),
  fetchHead: vi.fn(),
  openFile: vi.fn(),
  unlinkFile: vi.fn(),
}));

vi.mock('node:fs/promises', () => ({
  open: mocks.openFile,
  unlink: mocks.unlinkFile,
}));

vi.mock('../../config/env', () => ({
  env: {
    cloudinary: { folderPrefix: 'rms/test' },
    upload: {
      presignTtlMinutes: 15,
      maxImageBytes: 8_388_608,
      maxDocumentBytes: 20_971_520,
      maxStoredBytes: 26_214_400,
      signedUrlTtlSeconds: 600,
    },
  },
}));

vi.mock('../../models/media.models', () => ({
  MediaAsset: {
    findByPk: mocks.findByPk,
    update: mocks.update,
  },
}));

vi.mock('../../services/media/cloudinary.client', () => ({
  buildMediaUrlWithExpiry: mocks.buildUrl,
  getCloudinaryResource: mocks.resource,
  downloadCloudinaryAssetToTemp: mocks.download,
  fetchRemoteHead: mocks.fetchHead,
}));

vi.mock('../../services/media/media.service', () => ({
  queueMediaDeletion: mocks.queueDeletion,
  toPlainMedia: (media: unknown) => media,
}));

vi.mock('../../services/uploads/malwareScanner', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../services/uploads/malwareScanner')>();

  return {
    ...actual,
    scanFile: mocks.scan,
  };
});

import { completeUpload } from '../../services/uploads/complete.service';
import {
  MalwareDetectedError,
  MalwareScannerUnavailableError,
} from '../../services/uploads/malwareScanner';

const createdAt = new Date();

const media = (overrides: Partial<MediaAssetAttributes> = {}): MediaAssetAttributes => ({
  id: 9,
  publicId: 'rms/test/private/payment_proof/7/2026/file',
  assetId: null,
  resourceType: 'image',
  deliveryType: 'authenticated',
  format: 'pdf',
  mimeType: 'application/pdf',
  bytes: 1024,
  width: null,
  height: null,
  sha256: null,
  purpose: 'payment_proof',
  status: 'pending',
  uploadedBy: 7,
  errorMessage: null,
  attachedAt: null,
  deletedAt: null,
  createdAt,
  updatedAt: createdAt,
  ...overrides,
});

const resource = {
  public_id: 'rms/test/private/payment_proof/7/2026/file',
  asset_id: 'cloud-asset',
  bytes: 2048,
  format: 'pdf',
  resource_type: 'image',
  type: 'authenticated',
};

beforeEach(() => {
  mocks.findByPk.mockReset();
  mocks.update.mockReset();
  mocks.resource.mockReset();
  mocks.download.mockReset();
  mocks.scan.mockReset();
  mocks.queueDeletion.mockReset();
  mocks.buildUrl.mockReset();
  mocks.fetchHead.mockReset();
  mocks.openFile.mockReset();
  mocks.unlinkFile.mockReset();
  mocks.update.mockResolvedValue([1]);
  mocks.buildUrl.mockReturnValue({
    url: 'https://api.cloudinary.com/download?signature=x',
    expiresAt: '2026-01-01T00:10:00.000Z',
  });
  mocks.download.mockResolvedValue({
    path: 'C:/tmp/scan.pdf',
    bytes: 2048,
    sha256: 'a'.repeat(64),
  });
  mocks.scan.mockResolvedValue('clean');
  mocks.unlinkFile.mockResolvedValue(undefined);
  mocks.openFile.mockResolvedValue({
    read: async (buffer: Buffer) => {
      buffer.write('%PDF-1.7', 0, 'ascii');
      return { bytesRead: 12 };
    },
    close: vi.fn().mockResolvedValue(undefined),
  });
});

describe('completeUpload', () => {
  it('verifies an image-hosted PDF, scans it and marks the row uploaded', async () => {
    mocks.findByPk.mockResolvedValue(media());
    mocks.resource.mockResolvedValue(resource);

    const result = await completeUpload(7, { mediaId: 9 });

    expect(result).toMatchObject({
      mediaId: 9,
      status: 'uploaded',
      bytes: 2048,
      mimeType: 'application/pdf',
    });
    expect(mocks.update).toHaveBeenNthCalledWith(
      1,
      { status: 'verifying', errorMessage: null },
      { where: { id: 9, status: 'pending' } },
    );
    expect(mocks.scan).toHaveBeenCalledWith('C:/tmp/scan.pdf');
    expect(mocks.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: 'uploaded',
        assetId: 'cloud-asset',
        sha256: 'a'.repeat(64),
      }),
      { where: { id: 9, status: 'verifying' } },
    );
  });

  it('rejects rows that are already being verified or are no longer pending', async () => {
    mocks.findByPk.mockResolvedValue(media({ status: 'verifying' }));
    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'STATE_CONFLICT',
    });

    mocks.findByPk.mockResolvedValue(media({ status: 'failed' }));
    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_NOT_FOUND',
    });
  });

  it('returns the current row when another request wins the verification claim', async () => {
    mocks.findByPk
      .mockResolvedValueOnce(media())
      .mockResolvedValueOnce(media({ status: 'uploaded' }));
    mocks.update.mockResolvedValueOnce([0]);

    await expect(completeUpload(7, { mediaId: 9 })).resolves.toMatchObject({
      status: 'uploaded',
    });
    expect(mocks.resource).not.toHaveBeenCalled();
  });

  it('rejects claim races that are verifying or missing', async () => {
    mocks.findByPk
      .mockResolvedValueOnce(media())
      .mockResolvedValueOnce(media({ status: 'verifying' }));
    mocks.update.mockResolvedValueOnce([0]);
    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'STATE_CONFLICT',
    });

    mocks.findByPk.mockReset();
    mocks.findByPk.mockResolvedValueOnce(media()).mockResolvedValueOnce(null);
    mocks.update.mockResolvedValueOnce([0]);
    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_NOT_FOUND',
    });
  });

  it('returns uploaded and attached rows idempotently', async () => {
    mocks.findByPk.mockResolvedValue(media({ status: 'uploaded' }));

    await expect(completeUpload(7, { mediaId: 9 })).resolves.toMatchObject({
      status: 'uploaded',
    });
    expect(mocks.resource).not.toHaveBeenCalled();

    mocks.findByPk.mockResolvedValue(media({ status: 'attached' }));
    await expect(completeUpload(7, { mediaId: 9 })).resolves.toMatchObject({
      status: 'attached',
    });
  });

  it('rejects expired pending uploads and queues deletion', async () => {
    mocks.findByPk.mockResolvedValue(
      media({ createdAt: new Date(Date.now() - 16 * 60_000) }),
    );

    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_NOT_FOUND',
    });
    expect(mocks.update).toHaveBeenCalledWith(
      { status: 'delete_pending', errorMessage: 'Presign expired' },
      { where: { id: 9, status: 'pending' } },
    );
    expect(mocks.queueDeletion).toHaveBeenCalledWith(9);
  });

  it('resets to pending when Cloudinary cannot find the file yet', async () => {
    mocks.findByPk.mockResolvedValue(media());
    mocks.resource.mockResolvedValue(null);

    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_NOT_FOUND',
    });
    expect(mocks.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'pending' }),
      { where: { id: 9, status: 'verifying' } },
    );
  });

  it('rejects malware and queues deletion', async () => {
    mocks.findByPk.mockResolvedValue(media());
    mocks.resource.mockResolvedValue(resource);
    mocks.scan.mockRejectedValue(new MalwareDetectedError());

    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_REJECTED_MALWARE',
    });
    expect(mocks.queueDeletion).toHaveBeenCalledWith(9);
  });

  it('enforces the purpose limit, not just the global stored limit', async () => {
    mocks.findByPk.mockResolvedValue(media());
    mocks.resource.mockResolvedValue({ ...resource, bytes: 20_971_521 });

    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_TOO_LARGE',
    });
    expect(mocks.queueDeletion).toHaveBeenCalledWith(9);
  });

  it('rejects content that does not match the declared format', async () => {
    mocks.findByPk.mockResolvedValue(media());
    mocks.resource.mockResolvedValue({ ...resource, bytes: 30_000_000 });

    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_TOO_LARGE',
    });
    expect(mocks.queueDeletion).toHaveBeenCalledWith(9);
  });

  it('rejects mismatched resource type, delivery type, format and MIME', async () => {
    mocks.findByPk.mockResolvedValue(media());
    mocks.resource.mockResolvedValue({ ...resource, resource_type: 'raw' });

    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_CONTENT_MISMATCH',
    });

    mocks.resource.mockResolvedValue({ ...resource, type: 'upload' });
    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_CONTENT_MISMATCH',
    });

    mocks.resource.mockResolvedValue({ ...resource, format: 'webp' });
    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_CONTENT_MISMATCH',
    });

    mocks.resource.mockResolvedValue(resource);
    mocks.findByPk.mockResolvedValue(media({ mimeType: 'application/x-pdf' }));
    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_CONTENT_MISMATCH',
    });
  });

  it('rejects a client-supplied object key that does not match', async () => {
    mocks.findByPk.mockResolvedValue(media());
    mocks.resource.mockResolvedValue(resource);

    await expect(
      completeUpload(7, { mediaId: 9, objectKey: 'rms/other/file' }),
    ).rejects.toMatchObject({ code: 'UPLOAD_CONTENT_MISMATCH' });
    expect(mocks.queueDeletion).toHaveBeenCalledWith(9);
  });

  it('rejects PDF content whose magic bytes are invalid', async () => {
    mocks.findByPk.mockResolvedValue(media());
    mocks.resource.mockResolvedValue(resource);
    mocks.openFile.mockResolvedValue({
      read: async (buffer: Buffer) => {
        buffer.write('not-a-pdf', 0, 'ascii');
        return { bytesRead: 9 };
      },
      close: vi.fn().mockResolvedValue(undefined),
    });

    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_CONTENT_MISMATCH',
    });
    expect(mocks.queueDeletion).toHaveBeenCalledWith(9);
  });

  it('fails closed when the malware scanner is unavailable', async () => {
    mocks.findByPk.mockResolvedValue(media());
    mocks.resource.mockResolvedValue(resource);
    mocks.scan.mockRejectedValue(new MalwareScannerUnavailableError());

    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'DEPENDENCY_FAILED',
    });
    expect(mocks.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'pending' }),
      { where: { id: 9, status: 'verifying' } },
    );
  });

  it('maps oversized downloads to the upload size error', async () => {
    mocks.findByPk.mockResolvedValue(media());
    mocks.resource.mockResolvedValue(resource);
    mocks.download.mockRejectedValue(new Error('FILE_TOO_LARGE'));

    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_TOO_LARGE',
    });
  });

  it('rejects an invalid image signature', async () => {
    mocks.findByPk.mockResolvedValue(
      media({
        resourceType: 'image',
        deliveryType: 'upload',
        format: 'png',
        mimeType: 'image/png',
        purpose: 'avatar',
        publicId: 'rms/test/public/avatar/2026/file',
      }),
    );
    mocks.resource.mockResolvedValue({
      public_id: 'rms/test/public/avatar/2026/file',
      asset_id: 'cloud-asset',
      bytes: 2048,
      format: 'png',
      resource_type: 'image',
      type: 'upload',
    });
    mocks.fetchHead.mockResolvedValue(Buffer.from('not-an-image'));

    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_CONTENT_MISMATCH',
    });
    expect(mocks.queueDeletion).toHaveBeenCalledWith(9);
  });

  it('fails closed when the image signature endpoint errors or returns no data', async () => {
    mocks.findByPk.mockResolvedValue(
      media({
        resourceType: 'image',
        deliveryType: 'upload',
        format: 'png',
        mimeType: 'image/png',
        purpose: 'avatar',
        publicId: 'rms/test/public/avatar/2026/file',
      }),
    );
    mocks.resource.mockResolvedValue({
      public_id: 'rms/test/public/avatar/2026/file',
      asset_id: 'cloud-asset',
      bytes: 2048,
      format: 'png',
      resource_type: 'image',
      type: 'upload',
    });

    mocks.fetchHead.mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'DEPENDENCY_FAILED',
    });
    expect(mocks.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'pending' }),
      { where: { id: 9, status: 'verifying' } },
    );

    mocks.fetchHead.mockResolvedValueOnce(null);
    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'DEPENDENCY_FAILED',
    });
    expect(mocks.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'pending' }),
      { where: { id: 9, status: 'verifying' } },
    );
  });

  it('rejects unknown or foreign media', async () => {
    mocks.findByPk.mockResolvedValue(null);
    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'UPLOAD_NOT_FOUND',
    });

    mocks.findByPk.mockResolvedValue(media({ uploadedBy: 8 }));
    await expect(completeUpload(7, { mediaId: 9 })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});
