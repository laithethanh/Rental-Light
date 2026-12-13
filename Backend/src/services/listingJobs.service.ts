import { Op } from 'sequelize';
import { Listing } from '../models';
import { bumpPublicCatalogCache } from './publicCatalogCache.service';

const EXPIRE_INTERVAL_MS = 5 * 60 * 1000;

let timer: NodeJS.Timeout | undefined;

export const runExpireJob = async (): Promise<void> => {
  try {
    const now = new Date();

    const [affected] = await Listing.update(
      { status: 'expired' },
      {
        where: {
          status: 'published',
          expiresAt: { [Op.lt]: now },
        },
      },
    );

    if (affected > 0) {
      void bumpPublicCatalogCache();
    }
  } catch (error) {
    console.error('[listing-jobs] expire job failed', error);
  }
};

export const startListingJobs = (): void => {
  if (timer !== undefined) return;
  void runExpireJob();
  timer = setInterval(() => {
    void runExpireJob();
  }, EXPIRE_INTERVAL_MS);
  timer.unref();
};

export const stopListingJobs = (): void => {
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
};
