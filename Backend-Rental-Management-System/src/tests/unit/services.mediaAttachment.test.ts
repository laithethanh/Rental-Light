import type { Transaction } from 'sequelize';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaAssetAttributes } from '../../models/media.models';

const mocks = vi.hoisted(() => ({
  findByPk: vi.fn(),
  update: vi.fn(),
}));

vi.mock('../../models/media.models', () => ({
  MediaAsset: {
    findByPk: mocks.findByPk,
    update: mocks.update,
  },
}));

import { attachMedia } from '../../services/media/mediaAttachment.service';

const transaction = { LOCK: { UPDATE: 'UPDATE' } } as unknown as Transaction;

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
  status: 'uploaded',
  uploadedBy: 7,
  errorMessage: null,
  attachedAt: null,
  deletedAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  ...overrides,
});

beforeEach(() => {
  mocks.findByPk.mockReset();
  mocks.update.mockReset();
  mocks.findByPk.mockResolvedValue(media());
  mocks.update.mockResolvedValue([1]);
});

describe('attachMedia', () => {
  it('attaches an uploaded file inside the caller transaction', async () => {
    const attach = vi.fn(async () => undefined);

    const result = await attachMedia({
      mediaId: 9,
      actorId: 7,
      purpose: 'avatar',
      transaction,
      attach,
    });

    expect(mocks.findByPk).toHaveBeenCalledWith(9, {
      transaction,
      lock: 'UPDATE',
    });
    expect(attach).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }));
    expect(mocks.update).toHaveBeenCalledWith(
      { status: 'attached', attachedAt: expect.any(Date) },
      { where: { id: 9, status: 'uploaded' }, transaction },
    );
    expect(result).toMatchObject({ id: 9, status: 'attached' });
  });

  it('rejects missing media', async () => {
    mocks.findByPk.mockResolvedValue(null);

    await expect(
      attachMedia({
        mediaId: 9,
        actorId: 7,
        purpose: 'avatar',
        transaction,
        attach: vi.fn(),
      }),
    ).rejects.toMatchObject({ code: 'UPLOAD_NOT_FOUND' });
  });

  it('rejects files uploaded by another user', async () => {
    await expect(
      attachMedia({
        mediaId: 9,
        actorId: 8,
        purpose: 'avatar',
        transaction,
        attach: vi.fn(),
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects files uploaded for another purpose', async () => {
    await expect(
      attachMedia({
        mediaId: 9,
        actorId: 7,
        purpose: 'kyc',
        transaction,
        attach: vi.fn(),
      }),
    ).rejects.toMatchObject({ code: 'UPLOAD_CONTENT_MISMATCH' });
  });

  it('rejects files that are no longer uploaded', async () => {
    mocks.findByPk.mockResolvedValue(media({ status: 'attached' }));

    await expect(
      attachMedia({
        mediaId: 9,
        actorId: 7,
        purpose: 'avatar',
        transaction,
        attach: vi.fn(),
      }),
    ).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
  });

  it('rolls back when the resource attach callback fails', async () => {
    const attach = vi.fn(async () => {
      throw new Error('attach failed');
    });

    await expect(
      attachMedia({
        mediaId: 9,
        actorId: 7,
        purpose: 'avatar',
        transaction,
        attach,
      }),
    ).rejects.toThrow('attach failed');
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('rejects when another request claims the file first', async () => {
    mocks.update.mockResolvedValue([0]);

    await expect(
      attachMedia({
        mediaId: 9,
        actorId: 7,
        purpose: 'avatar',
        transaction,
        attach: vi.fn(),
      }),
    ).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
  });
});
