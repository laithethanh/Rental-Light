import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { recordActivity } from '../../services/activityLog.service';
import { resetDatabase } from '../helpers/database';

const countLogs = async (actionType: string): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(
    'SELECT COUNT(*) AS total FROM activity_logs WHERE actionType = ?',
    { replacements: [actionType], type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.total ?? 0);
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('recordActivity in a database transaction', () => {
  it('commits the log together with the business transaction', async () => {
    const transaction = await sequelize.transaction();

    await recordActivity(
      {
        userId: null,
        actionType: 'activity_tx_commit',
        entityType: 'user',
        entityId: 1,
        newData: { ok: true },
      },
      { transaction },
    );

    expect(await countLogs('activity_tx_commit')).toBe(0);
    await transaction.commit();
    expect(await countLogs('activity_tx_commit')).toBe(1);
  });

  it('does not persist the log when the transaction is rolled back', async () => {
    const transaction = await sequelize.transaction();

    await recordActivity(
      {
        userId: null,
        actionType: 'activity_tx_rollback',
        entityType: 'user',
        entityId: 1,
      },
      { transaction },
    );

    await transaction.rollback();
    expect(await countLogs('activity_tx_rollback')).toBe(0);
  });

  it('does not persist the log when a later step fails and rolls back', async () => {
    const transaction = await sequelize.transaction();

    try {
      await recordActivity(
        {
          userId: null,
          actionType: 'activity_tx_failure',
          entityType: 'user',
          entityId: 1,
        },
        { transaction },
      );
      throw new Error('business failure');
    } catch {
      await transaction.rollback();
    }

    expect(await countLogs('activity_tx_failure')).toBe(0);
  });
});
