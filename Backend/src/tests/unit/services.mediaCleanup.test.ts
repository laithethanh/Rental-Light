import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Op } from 'sequelize';
import { env } from '../../config/env';
import type { MediaAssetAttributes } from '../../models/media.models';

const mocks = vi.hoisted(() => ({
  findAll: vi.fn(),
  update: vi.fn(),
  destroy: vi.fn(),
  readdir: vi.fn(),
  stat: vi.fn(),
  unlink: vi.fn(),
}));

vi.mock('../../models/media.models', () => ({
  MediaAsset: {
    findAll: mocks.findAll,
    update: mocks.update,
  },
}));

vi.mock('../../services/media/cloudinary.client', () => ({
  destroyCloudinaryAsset: mocks.destroy,
}));

vi.mock('node:fs/promises', () => ({
  readdir: mocks.readdir,
  stat: mocks.stat,
  unlink: mocks.unlink,
}));

import {
  cleanupMedia,
  startMediaCleanup,
  stopMediaCleanup,
  sweepTempFiles,
} from '../../services/media/media.cleanup';

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const updatedAt = new Date('2026-01-02T00:00:00.000Z');
const originalCleanupEnabled = env.media.cleanupEnabled;

const setCleanupEnabled = (enabled: boolean): void => {
  Object.defineProperty(env.media, 'cleanupEnabled', { value: enabled });
};

const media = (overrides: Partial<MediaAssetAttributes> = {}): MediaAssetAttributes => ({
  id: 1,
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
  mocks.unlink.mockResolvedValue(undefined);
  mocks.readdir.mockRejectedValue(new Error('missing'));
});

afterEach(() => {
  stopMediaCleanup();
  setCleanupEnabled(originalCleanupEnabled);
  vi.useRealTimers();
});

describe('media cleanup', () => {
  it('moves stale rows to delete_pending and deletes Cloudinary assets', async () => {
    mocks.findAll
      .mockResolvedValueOnce([media({ id: 1, status: 'pending' })])
      .mockResolvedValueOnce([media({ id: 5, status: 'verifying' })])
      .mockResolvedValueOnce([media({ id: 2, status: 'uploaded' })])
      .mockResolvedValueOnce([media({ id: 3, status: 'failed' })])
      .mockResolvedValueOnce([media({ id: 4, status: 'delete_pending' })]);
    mocks.destroy.mockResolvedValue(undefined);

    const result = await cleanupMedia();

    expect(result).toEqual({ removed: 1, failed: 0 });
    expect(mocks.update).toHaveBeenCalledWith(
      { status: 'delete_pending' },
      {
        where: {
          id: 1,
          status: 'pending',
          updatedAt: { [Op.lt]: expect.any(Date) },
        },
      },
    );
    expect(mocks.update).toHaveBeenCalledWith(
      { status: 'delete_pending' },
      {
        where: {
          id: 5,
          status: 'verifying',
          updatedAt: { [Op.lt]: expect.any(Date) },
        },
      },
    );
    expect(mocks.update).toHaveBeenCalledWith(
      { status: 'delete_pending' },
      {
        where: {
          id: 2,
          status: 'uploaded',
          updatedAt: { [Op.lt]: expect.any(Date) },
        },
      },
    );
    expect(mocks.update).toHaveBeenCalledWith(
      { status: 'delete_pending' },
      {
        where: {
          id: 3,
          status: 'failed',
          updatedAt: { [Op.lt]: expect.any(Date) },
        },
      },
    );
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'deleted', deletedAt: expect.any(Date) }),
      { where: { id: 4, status: 'delete_pending' } },
    );
  });

  it('does not claim a row whose status changed before the update', async () => {
    mocks.findAll
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([media({ id: 1, status: 'uploaded' })])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    mocks.update.mockResolvedValue([0]);

    const result = await cleanupMedia();

    expect(result).toEqual({ removed: 0, failed: 0 });
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledWith(
      { status: 'delete_pending' },
      {
        where: {
          id: 1,
          status: 'uploaded',
          updatedAt: { [Op.lt]: expect.any(Date) },
        },
      },
    );
    expect(mocks.destroy).not.toHaveBeenCalled();
  });

  it('keeps orphaned uploaded assets longer than unfinished uploads', async () => {
    vi.useFakeTimers();
    const now = new Date('2026-02-01T00:00:00.000Z');
    vi.setSystemTime(now);
    mocks.findAll.mockResolvedValue([]);

    await cleanupMedia();

    const cutoffFor = (status: string): Date => {
      const call = mocks.findAll.mock.calls.find(
        ([options]) => options?.where?.status === status,
      );
      return call?.[0].where.updatedAt[Op.lt] as Date;
    };

    expect(cutoffFor('pending')).toEqual(
      new Date(now.getTime() - env.media.pendingTtlMinutes * 60_000),
    );
    expect(cutoffFor('verifying')).toEqual(
      new Date(now.getTime() - env.media.pendingTtlMinutes * 60_000),
    );
    expect(cutoffFor('failed')).toEqual(
      new Date(now.getTime() - env.media.pendingTtlMinutes * 60_000),
    );
    expect(cutoffFor('uploaded')).toEqual(
      new Date(now.getTime() - env.media.orphanTtlMinutes * 60_000),
    );
  });

  it('keeps failed deletes for a later retry', async () => {
    mocks.findAll
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([media({ id: 4, status: 'delete_pending' })]);
    mocks.destroy.mockRejectedValue(new Error('cloudinary down'));

    const result = await cleanupMedia();

    expect(result).toEqual({ removed: 0, failed: 1 });
    expect(mocks.update).toHaveBeenCalledWith(
      { errorMessage: 'Cloudinary delete failed' },
      { where: { id: 4, status: 'delete_pending' } },
    );
  });

  it('removes only stale regular files from the temp directory', async () => {
    const oldTime = Date.now() - (env.media.pendingTtlMinutes + 1) * 60_000;
    mocks.readdir.mockResolvedValue(['old', 'new', 'folder']);
    mocks.stat.mockImplementation(async (path: string) => {
      if (path.endsWith('old')) {
        return { isFile: () => true, mtimeMs: oldTime };
      }
      if (path.endsWith('new')) {
        return { isFile: () => true, mtimeMs: Date.now() };
      }
      return { isFile: () => false, mtimeMs: oldTime };
    });

    await expect(sweepTempFiles()).resolves.toBe(1);
    expect(mocks.unlink).toHaveBeenCalledTimes(1);
    expect(mocks.unlink).toHaveBeenCalledWith(expect.stringMatching(/old$/));
  });

  it('returns zero when the temp directory cannot be read', async () => {
    await expect(sweepTempFiles()).resolves.toBe(0);
  });

  it('continues sweeping after individual stat and unlink failures', async () => {
    const oldTime = Date.now() - (env.media.pendingTtlMinutes + 1) * 60_000;
    mocks.readdir.mockResolvedValue(['unreadable', 'cannot-delete', 'old-ok']);
    mocks.stat.mockImplementation(async (path: string) => {
      if (path.endsWith('unreadable')) {
        throw new Error('permission denied');
      }

      return { isFile: () => true, mtimeMs: oldTime };
    });
    mocks.unlink.mockImplementation(async (path: string) => {
      if (path.endsWith('cannot-delete')) {
        throw new Error('file is locked');
      }
    });

    await expect(sweepTempFiles()).resolves.toBe(1);
    expect(mocks.stat).toHaveBeenCalledTimes(3);
    expect(mocks.unlink).toHaveBeenCalledTimes(2);
    expect(mocks.unlink).toHaveBeenLastCalledWith(expect.stringMatching(/old-ok$/));
  });

  it('does not delete assets when the database cannot claim stale rows', async () => {
    mocks.findAll.mockResolvedValueOnce([media({ status: 'uploaded' })]);
    mocks.update.mockRejectedValueOnce(new Error('database unavailable'));

    await expect(cleanupMedia()).rejects.toThrow('database unavailable');
    expect(mocks.destroy).not.toHaveBeenCalled();
    expect(mocks.findAll).toHaveBeenCalledOnce();
  });

  it('starts one cleanup interval when enabled and stops it cleanly', async () => {
    setCleanupEnabled(true);
    mocks.findAll.mockResolvedValue([]);
    vi.useFakeTimers();

    startMediaCleanup();
    startMediaCleanup();

    expect(vi.getTimerCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(env.media.cleanupIntervalMs);
    expect(mocks.findAll).toHaveBeenCalledTimes(5);

    stopMediaCleanup();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not schedule cleanup when disabled', () => {
    setCleanupEnabled(false);
    vi.useFakeTimers();

    startMediaCleanup();

    expect(vi.getTimerCount()).toBe(0);
  });
});
