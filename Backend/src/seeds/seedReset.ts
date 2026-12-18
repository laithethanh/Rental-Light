import { QueryTypes } from 'sequelize';
import { sequelize } from '../models';

const KEEP_TABLES = new Set([
  'amenities',
  'app_settings',
  'permissions',
  'role_permissions',
  'roles',
]);

interface TableRow {
  name: string;
}

export const resetSeedData = async (): Promise<void> => {
  await sequelize.query('UPDATE app_settings SET logoMediaId = NULL');
  await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');

  try {
    const tables = await sequelize.query<TableRow>(
      "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'",
      { type: QueryTypes.SELECT },
    );

    for (const table of tables) {
      if (!KEEP_TABLES.has(table.name)) {
        await sequelize.query(`TRUNCATE TABLE \`${table.name}\``);
      }
    }

    console.log(`[reset] Đã xoá ${tables.length - KEEP_TABLES.size} bảng dữ liệu nghiệp vụ.`);
  } finally {
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
  }
};

const main = async (): Promise<void> => {
  await sequelize.authenticate();

  try {
    await resetSeedData();
    console.log('[reset] Hoàn tất.');
  } finally {
    await sequelize.close();
  }
};

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error('[reset] Thất bại:', error);
    process.exitCode = 1;
  });
}
