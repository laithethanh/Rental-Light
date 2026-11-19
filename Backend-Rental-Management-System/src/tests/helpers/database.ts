import { QueryTypes, type Sequelize } from 'sequelize';

/**
 * Catalog/reference tables created by Database/seed/seed.sql.
 * They are kept between tests unless `keepReferenceData` is disabled.
 */
export const REFERENCE_TABLES: ReadonlySet<string> = new Set([
  'app_settings',
  'amenities',
  'roles',
  'permissions',
  'role_permissions',
]);

export interface ResetDatabaseOptions {
  keepReferenceData?: boolean;
}

const quoteIdentifier = (identifier: string): string =>
  `\`${identifier.replace(/`/g, '``')}\``;

export const listTables = async (sequelize: Sequelize): Promise<string[]> => {
  const rows = await sequelize.query<{ tableName: string }>(
    `SELECT TABLE_NAME AS tableName
       FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_TYPE = 'BASE TABLE'
      ORDER BY TABLE_NAME`,
    { type: QueryTypes.SELECT },
  );

  return rows.map((row) => row.tableName);
};

/**
 * Empties all application tables while optionally preserving seed/reference data.
 *
 * `FOREIGN_KEY_CHECKS` is disabled so table order and cyclic references do not
 * matter. `TRUNCATE` also resets AUTO_INCREMENT counters.
 */
export const resetDatabase = async (
  sequelize: Sequelize,
  options: ResetDatabaseOptions = {},
): Promise<void> => {
  const keepReferenceData = options.keepReferenceData ?? true;
  const tables = await listTables(sequelize);

  // `SET FOREIGN_KEY_CHECKS` is session-scoped: every statement must run on the
  // same pooled connection. The transaction pins that connection for us.
  await sequelize.transaction(async (transaction) => {
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 0', { transaction });

    try {
      for (const table of tables) {
        if (keepReferenceData && REFERENCE_TABLES.has(table)) {
          continue;
        }

        await sequelize.query(`TRUNCATE TABLE ${quoteIdentifier(table)}`, {
          transaction,
        });
      }
    } finally {
      await sequelize.query('SET FOREIGN_KEY_CHECKS = 1', { transaction });
    }
  });
};
