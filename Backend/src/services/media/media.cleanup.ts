import { readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { Op } from 'sequelize';
import { env } from '../../config/env';
import { MediaAsset, type MediaAssetAttributes } from '../../models/media.models';
import { logger } from '../../utils/logger';
import { destroyCloudinaryAsset } from './cloudinary.client';

const olderThan = (minutes: number): Date => new Date(Date.now() - minutes * 60_000);

export const sweepTempFiles = async (): Promise<number> => {
  let entries: string[];

  try {
    entries = await readdir(env.upload.tmpDir);
  } catch {
    return 0;
  }

  const cutoff = Date.now() - env.media.pendingTtlMinutes * 60_000;
  let removed = 0;

  for (const entry of entries) {
    const path = join(env.upload.tmpDir, entry);

    try {
      const info = await stat(path);

      if (info.isFile() && info.mtimeMs < cutoff) {
        await unlink(path);
        removed += 1;
      }
    } catch {
      continue;
    }
  }

  return removed;
};

const claimDeletable = async (
  status: 'pending' | 'verifying' | 'uploaded' | 'failed',
): Promise<number> => {
  const ttlMinutes =
    status === 'uploaded' ? env.media.orphanTtlMinutes : env.media.pendingTtlMinutes;
  const cutoff = olderThan(ttlMinutes);
  const rows = (await MediaAsset.findAll({
    where: { status, updatedAt: { [Op.lt]: cutoff } },
    limit: 100,
  })) as unknown as MediaAssetAttributes[];

  let claimed = 0;

  for (const row of rows) {
    const [affected] = await MediaAsset.update(
      { status: 'delete_pending' },
      { where: { id: row.id, status, updatedAt: { [Op.lt]: cutoff } } },
    );

    claimed += affected;
  }

  return claimed;
};

export const cleanupMedia = async (): Promise<{ removed: number; failed: number }> => {
  let removed = 0;
  let failed = 0;

  await claimDeletable('pending');
  await claimDeletable('verifying');
  await claimDeletable('uploaded');
  await claimDeletable('failed');

  const pendingDeletes = (await MediaAsset.findAll({
    where: {
      status: 'delete_pending',
      updatedAt: { [Op.lt]: olderThan(env.media.deleteRetryMinutes) },
    },
    limit: 100,
  })) as unknown as MediaAssetAttributes[];

  for (const media of pendingDeletes) {
    try {
      await destroyCloudinaryAsset(media);
      await MediaAsset.update(
        { status: 'deleted', deletedAt: new Date() },
        { where: { id: media.id, status: 'delete_pending' } },
      );
      removed += 1;
    } catch {
      await MediaAsset.update(
        { errorMessage: 'Cloudinary delete failed' },
        { where: { id: media.id, status: 'delete_pending' } },
      );
      failed += 1;
    }
  }

  await sweepTempFiles();

  return { removed, failed };
};

let timer: NodeJS.Timeout | null = null;

export const startMediaCleanup = (): void => {
  if (!env.media.cleanupEnabled || timer !== null) {
    return;
  }

  timer = setInterval(() => {
    cleanupMedia()
      .then((result) => {
        if (result.removed > 0 || result.failed > 0) {
          logger.info('media_cleanup_completed', {
            status: result.failed > 0 ? 'partial' : 'ok',
          });
        }
      })
      .catch(() => {
        logger.error('media_cleanup_failed', { operation: 'cleanup' });
      });
  }, env.media.cleanupIntervalMs);

  timer.unref();
};

export const stopMediaCleanup = (): void => {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
};
