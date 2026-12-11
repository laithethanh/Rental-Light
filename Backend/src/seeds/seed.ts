import { sequelize } from '../models';
import { verifyEnumCoverage } from './seedCoverage';
import { seedFakerData } from './seedFaker';
import { resetSeedData } from './seedReset';

const main = async (): Promise<void> => {
  await sequelize.authenticate();

  try {
    await resetSeedData();
    const summary = await seedFakerData();
    console.log('[seed] Hoàn tất:', summary);

    const gaps = await verifyEnumCoverage();
    if (gaps.length > 0) {
      console.error('[coverage] Còn thiếu giá trị enum:');
      for (const gap of gaps) {
        console.error(`  - ${gap.table}.${gap.column}: ${gap.missing.join(', ')}`);
      }
      process.exitCode = 1;
      return;
    }

    console.log('[coverage] Đã phủ đủ toàn bộ giá trị enum.');
  } finally {
    await sequelize.close();
  }
};

main().catch((error: unknown) => {
  console.error('[seed] Thất bại:', error);
  process.exitCode = 1;
});
