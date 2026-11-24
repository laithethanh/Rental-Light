import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaAssetAttributes } from '../../models/media.models';
import type { ProcessedImage } from '../../types/upload';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  findByPk: vi.fn(),
  findAll: vi.fn(),
  upload: vi.fn(),
  destroy: vi.fn(),
  buildUrl: vi.fn(),
  buildPublicId: vi.fn(() => 'rms/test/avatar/public-id'),
}));

vi.mock('../../models/media.models', () => ({
  MediaAsset: {
    create: mocks.create,
    update: mocks.update,
    findByPk: mocks.findByPk,
    findAll: mocks.findAll,
  },
}));

vi.mock('../../services/media/cloudinary.client', () => ({
  uploadToCloudinary: mocks.upload,
  destroyCloudinaryAsset: mocks.destroy,
  buildMediaUrl: mocks.buildUrl,
  buildCloudinaryPublicId: mocks.buildPublicId,
}));

import {
  createPendingMedia,
  markMediaAttached,
  queueMediaDeletion,
  resolveMediaUrl,
  resolveMediaUrls,
  uploadPendingMedia,
} from '../../services/media/media.service';

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const updatedAt = new Date('2026-01-02T00:00:00.000Z');

const processed: ProcessedImage = {
  path: 'storage/tmp/uploads/output.webp',
  format: 'webp',
  mimeType: 'image/webp',
  width: 512,
  height: 512,
  bytes: 1234,
  sha256: 'a'.repeat(64),
};

const media = (overrides: Partial<MediaAssetAttributes> = {}): MediaAssetAttributes => ({
  id: 9,
  publicId: 'public-id',
  assetId: 'asset-id',
  resourceType: 'image',
  deliveryType: 'upload',
  format: 'webp',
  mimeType: 'image/webp',
  bytes: 1234,
  width: 512,
  height: 512,
  sha256: 'a'.repeat(64),
  purpose: 'avatar',
  status: 'pending',
  uploadedBy: 7,
  errorMessage: null,
  attachedAt: null,
  deletedAt: null,
  createdAt,
  updatedAt,
  ...overrides,
});

beforeEach(() => {
  mocks.update.mockResolvedValue([1]);
  mocks.buildUrl.mockImplementation(
    (item: Pick<MediaAssetAttributes, 'publicId' | 'format'>) =>
      `https://cdn.example.com/${item.publicId}.${item.format}`,
  );
});

describe('media service', () => {
  it('creates a pending row before uploading', async () => {
    mocks.create.mockImplementation(async (data: Record<string, unknown>) => ({
      ...data,
      id: 9,
      createdAt,
      updatedAt,
    }));

    const result = await createPendingMedia({
      processed,
      purpose: 'avatar',
      deliveryType: 'upload',
      uploadedBy: 7,
    });

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'pending',
        purpose: 'avatar',
        publicId: 'rms/test/avatar/public-id',
        uploadedBy: 7,
        bytes: 1234,
        sha256: 'a'.repeat(64),
      }),
    );
    expect(result.id).toBe(9);
  });

  it('marks a row uploaded after Cloudinary succeeds', async () => {
    mocks.upload.mockResolvedValue({
      asset_id: 'cloud-asset',
      public_id: 'rms/test/avatar/public-id',
      bytes: 2000,
      width: 500,
      height: 400,
      format: 'webp',
    });

    const result = await uploadPendingMedia(media(), processed.path);

    expect(mocks.upload).toHaveBeenCalledWith(
      expect.objectContaining({ path: processed.path, publicId: 'public-id' }),
    );
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'uploaded', assetId: 'cloud-asset' }),
      { where: { id: 9 } },
    );
    expect(mocks.update.mock.calls[0][0]).not.toHaveProperty('publicId');
    expect(result).toMatchObject({
      status: 'uploaded',
      bytes: 2000,
      publicId: 'public-id',
    });
  });

  it('marks a row failed when Cloudinary throws', async () => {
    mocks.upload.mockRejectedValue(new Error('upload failed'));

    await expect(uploadPendingMedia(media(), processed.path)).rejects.toThrow('upload failed');

    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed', errorMessage: 'upload failed' }),
      { where: { id: 9 } },
    );
  });

  it('resolves only existing non-deleted media', async () => {
    mocks.findByPk.mockResolvedValueOnce(null);
    await expect(resolveMediaUrl(1)).resolves.toBeNull();

    mocks.findByPk.mockResolvedValueOnce(media({ status: 'deleted' }));
    await expect(resolveMediaUrl(1)).resolves.toBeNull();

    mocks.findByPk.mockResolvedValueOnce(media({ status: 'attached' }));
    await expect(resolveMediaUrl(1)).resolves.toBe(
      'https://cdn.example.com/public-id.webp',
    );
  });

  it('resolves media URLs in bulk without duplicates', async () => {
    await expect(resolveMediaUrls([])).resolves.toEqual(new Map());

    mocks.findAll.mockResolvedValue([media({ id: 1 }), media({ id: 2, publicId: 'second' })]);

    const result = await resolveMediaUrls([1, 1, 2]);

    expect(result.get(1)).toBe('https://cdn.example.com/public-id.webp');
    expect(result.get(2)).toBe('https://cdn.example.com/second.webp');
    expect(mocks.findAll).toHaveBeenCalledTimes(1);
  });

  it('marks media attached', async () => {
    await markMediaAttached(9);

    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'attached', attachedAt: expect.any(Date) }),
      { where: { id: 9, status: expect.anything() } },
    );
  });

  it('rejects attaching media that is no longer pending or uploaded', async () => {
    mocks.update.mockResolvedValue([0]);

    await expect(markMediaAttached(9)).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
  });

  it('skips deletion when another worker already claimed the media', async () => {
    mocks.findByPk.mockResolvedValue(media({ status: 'attached' }));
    mocks.update.mockResolvedValue([0]);

    await queueMediaDeletion(9);

    expect(mocks.destroy).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it('destroys an asset already marked delete_pending in the caller transaction', async () => {
    mocks.findByPk.mockResolvedValue(media({ status: 'delete_pending' }));
    mocks.destroy.mockResolvedValue(undefined);

    await queueMediaDeletion(9);

    expect(mocks.destroy).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }));
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'deleted', deletedAt: expect.any(Date) }),
      { where: { id: 9, status: 'delete_pending' } },
    );
  });

  it('queues deletion and destroys the Cloudinary asset', async () => {
    mocks.findByPk.mockResolvedValue(media({ status: 'attached' }));
    mocks.destroy.mockResolvedValue(undefined);

    await queueMediaDeletion(9);

    expect(mocks.update).toHaveBeenNthCalledWith(
      1,
      { status: 'delete_pending' },
      { where: { id: 9, status: expect.anything() } },
    );
    expect(mocks.destroy).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }));
    expect(mocks.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ status: 'deleted', deletedAt: expect.any(Date) }),
      { where: { id: 9, status: 'delete_pending' } },
    );
  });

  it('leaves delete_pending for the cleanup job when Cloudinary fails', async () => {
    mocks.findByPk.mockResolvedValue(media({ status: 'attached' }));
    mocks.destroy.mockRejectedValue(new Error('delete failed'));

    await queueMediaDeletion(9);

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledWith(
      { status: 'delete_pending' },
      { where: { id: 9, status: expect.anything() } },
    );
  });

  it('ignores missing or already deleted media', async () => {
    mocks.findByPk.mockResolvedValueOnce(null);
    await queueMediaDeletion(1);

    mocks.findByPk.mockResolvedValueOnce(media({ status: 'deleted' }));
    await queueMediaDeletion(1);

    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.destroy).not.toHaveBeenCalled();
  });
});
