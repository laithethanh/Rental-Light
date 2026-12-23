import { QueryTypes } from 'sequelize';
import { sequelize } from '../models';

const KEEP_TABLES = new Set([
  'amenities',
  'app_settings',
  'permissions',
  'role_permissions',
  'roles',
  'listing_packages',
  'listing_boost_prices',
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

  await seedAdminAccount();
};

const ADMIN_PHONE = '0912345678';
const ADMIN_EMAIL = 'rental.system.admin@gmail.com';
const ADMIN_PASSWORD_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$0b54bL9TMEk2d/klpcAFNw$4a2q8rD7GrRsxcfSh8rg1/UCa9jeKJscNUtAkkviOvE';

const seedAdminAccount = async (): Promise<void> => {
  await sequelize.query(
    `INSERT INTO users (fullName, phone, email, password, avatarMediaId, status,
                        phoneVerifiedAt, emailVerifiedAt, lastLoginAt,
                        failedLoginCount, lockedUntil, deletedAt)
     VALUES (:fullName, :phone, :email, :password, NULL, 'active',
             NOW(), NOW(), NULL, 0, NULL, NULL)`,
    {
      replacements: {
        fullName: 'Quản trị hệ thống',
        phone: ADMIN_PHONE,
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD_HASH,
      },
    },
  );

  await sequelize.query(
    `INSERT INTO user_roles (userId, roleId, scopeType, grantedBy, expiresAt, revokedAt)
     SELECT u.id, r.id, r.scopeType, NULL, NULL, NULL
     FROM users u
     JOIN roles r ON r.name = 'admin'
     WHERE u.phone = :phone`,
    { replacements: { phone: ADMIN_PHONE } },
  );

  console.log('[reset] Đã tạo tài khoản admin mặc định.');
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
