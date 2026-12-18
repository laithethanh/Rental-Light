import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import * as reportService from '../../services/report.service';
import * as reviewService from '../../services/review.service';
import * as systemService from '../../services/system.service';
import {
  listActivityLogsQuerySchema,
  listAdminReportsQuerySchema,
  listAdminReviewsQuerySchema,
  moderateReviewSchema,
  systemReportQuerySchema,
  updateReportStatusSchema,
} from '../../validators/support.validator';
import { resetDatabase } from '../helpers/database';
import {
  createBill,
  createContract,
  createHouse,
  createPayment,
  createReview,
  createRoom,
  createUser,
  insertRow,
  updateRow,
} from '../helpers/factories';

const context = { ipAddress: '127.0.0.1', userAgent: 'vitest' } as never;

const countRows = async (sql: string, replacements: unknown[]): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(sql, {
    replacements,
    type: QueryTypes.SELECT,
  });
  return Number(rows[0]?.total ?? 0);
};

const reportRow = async (reportId: number) => {
  const rows = await sequelize.query<{
    status: string;
    handledBy: number | null;
    handledAt: Date | null;
  }>(
    'SELECT status, handledBy, handledAt FROM reports WHERE id = ?',
    { replacements: [reportId], type: QueryTypes.SELECT },
  );
  const row = rows[0];
  if (row === undefined) throw new Error(`Report ${reportId} not found`);
  return row;
};

const reviewRow = async (reviewId: number) => {
  const rows = await sequelize.query<{ status: string }>(
    'SELECT status FROM reviews WHERE id = ?',
    { replacements: [reviewId], type: QueryTypes.SELECT },
  );
  const row = rows[0];
  if (row === undefined) throw new Error(`Review ${reviewId} not found`);
  return row;
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('admin report moderation', () => {
  it('enforces the report state machine, stores handler metadata and logs activity', async () => {
    const adminId = await createUser(sequelize);
    const reporterId = await createUser(sequelize);
    const reportId = await insertRow(sequelize, 'reports', {
      reporterId,
      targetType: 'room',
      targetId: 123,
      reason: 'spam',
      description: 'spam room',
      status: 'open',
    });

    await expect(
      reportService.updateReportStatus(
        adminId,
        reportId,
        updateReportStatusSchema.parse({ status: 'resolved' }),
        context,
      ),
    ).rejects.toMatchObject({ code: 'STATE_CONFLICT' });

    const reviewing = await reportService.updateReportStatus(
      adminId,
      reportId,
      updateReportStatusSchema.parse({ status: 'reviewing' }),
      context,
    );
    expect(reviewing).toMatchObject({
      id: reportId,
      status: 'reviewing',
      handledBy: adminId,
      reporter: expect.objectContaining({ id: reporterId }),
      handler: expect.objectContaining({ id: adminId }),
    });
    expect((await reportRow(reportId)).handledAt).not.toBeNull();

    const resolved = await reportService.updateReportStatus(
      adminId,
      reportId,
      updateReportStatusSchema.parse({ status: 'resolved' }),
      context,
    );
    expect(resolved).toMatchObject({ status: 'resolved', handledBy: adminId });

    await expect(
      reportService.updateReportStatus(
        adminId,
        reportId,
        updateReportStatusSchema.parse({ status: 'dismissed' }),
        context,
      ),
    ).rejects.toMatchObject({ code: 'STATE_CONFLICT' });

    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM activity_logs WHERE entityType = ? AND entityId = ?',
        ['report', reportId],
      ),
    ).toBe(2);

    const listed = await reportService.listReports(
      listAdminReportsQuerySchema.parse({ status: 'resolved' }),
    );
    expect(listed.total).toBe(1);
    expect(listed.items[0]).toMatchObject({ id: reportId, status: 'resolved' });
    expect(listed.items[0]?.reporter).toMatchObject({ id: reporterId });
  });

  it('returns REPORT_NOT_FOUND for an unknown report', async () => {
    const adminId = await createUser(sequelize);

    await expect(
      reportService.updateReportStatus(
        adminId,
        999999,
        updateReportStatusSchema.parse({ status: 'reviewing' }),
        context,
      ),
    ).rejects.toMatchObject({ code: 'REPORT_NOT_FOUND' });
    await expect(reportService.getReport(999999)).rejects.toMatchObject({
      code: 'REPORT_NOT_FOUND',
    });
  });
});

describe('admin review moderation', () => {
  const setupReview = async () => {
    const adminId = await createUser(sequelize);
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId);
    const roomId = await createRoom(sequelize, houseId, { paidListing: false });
    const contractId = await createContract(sequelize, {
      roomId,
      landlordId,
      tenantId,
    });
    const reviewId = await createReview(sequelize, { houseId, userId: tenantId, contractId });
    return { adminId, tenantId, houseId, reviewId };
  };

  it('hides and restores reviews with notifications, activity and idempotent repeats', async () => {
    const { adminId, tenantId, houseId, reviewId } = await setupReview();

    const hidden = await reviewService.moderateReview(
      adminId,
      reviewId,
      moderateReviewSchema.parse({ status: 'hidden' }),
      context,
    );
    expect(hidden).toMatchObject({
      id: reviewId,
      status: 'hidden',
      user: expect.objectContaining({ id: tenantId }),
    });
    expect((await reviewRow(reviewId)).status).toBe('hidden');

    await reviewService.moderateReview(
      adminId,
      reviewId,
      moderateReviewSchema.parse({ status: 'hidden' }),
      context,
    );
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM notifications WHERE relatedType = ? AND relatedId = ?',
        ['review', reviewId],
      ),
    ).toBe(1);
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM activity_logs WHERE actionType = ? AND entityId = ?',
        ['review.hide', reviewId],
      ),
    ).toBe(1);

    const visible = await reviewService.moderateReview(
      adminId,
      reviewId,
      moderateReviewSchema.parse({ status: 'visible' }),
      context,
    );
    expect(visible).toMatchObject({ status: 'visible' });
    expect((await reviewRow(reviewId)).status).toBe('visible');

    const listed = await reviewService.listReviews(
      listAdminReviewsQuerySchema.parse({ status: 'visible', houseId, rating: 5 }),
    );
    expect(listed.total).toBe(1);
    expect(listed.items[0]).toMatchObject({
      id: reviewId,
      house: expect.objectContaining({ id: houseId }),
    });
  });

  it('returns REVIEW_NOT_FOUND for an unknown review', async () => {
    const adminId = await createUser(sequelize);

    await expect(
      reviewService.moderateReview(
        adminId,
        999999,
        moderateReviewSchema.parse({ status: 'hidden' }),
        context,
      ),
    ).rejects.toMatchObject({ code: 'REVIEW_NOT_FOUND' });
  });
});

describe('activity log viewer and system report', () => {
  it('filters activity logs and joins the actor summary', async () => {
    const adminId = await createUser(sequelize, { fullName: 'Admin Actor' });
    const reportId = await insertRow(sequelize, 'reports', {
      reporterId: adminId,
      targetType: 'room',
      targetId: 5,
      reason: 'other',
      status: 'open',
    });

    await reportService.updateReportStatus(
      adminId,
      reportId,
      updateReportStatusSchema.parse({ status: 'reviewing' }),
      context,
    );

    const logs = await systemService.listActivityLogs(
      listActivityLogsQuerySchema.parse({
        userId: adminId,
        actionType: 'report.reviewing',
      }),
    );

    expect(logs.total).toBe(1);
    expect(logs.items[0]).toMatchObject({
      userId: adminId,
      actionType: 'report.reviewing',
      entityType: 'report',
      entityId: reportId,
      user: expect.objectContaining({ id: adminId, fullName: 'Admin Actor' }),
    });
  });

  it('aggregates overview counts and period money totals as strings', async () => {
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId);
    const roomId = await createRoom(sequelize, houseId, { paidListing: false });
    const contractId = await createContract(sequelize, {
      roomId,
      landlordId,
      tenantId,
    });
    const billId = await createBill(sequelize, { contractId, landlordId }, {
      status: 'unpaid',
      totalAmount: '3000000.00',
      paidAmount: '0.00',
    });
    await createPayment(sequelize, { payerId: tenantId, landlordId }, {
      billId,
      amount: '3000000.00',
      status: 'success',
      idempotencyKey: 'pay-report-1',
    });

    const from = new Date(Date.now() - 60_000);
    const to = new Date(Date.now() + 60_000);
    const report = await systemService.getSystemReport(
      systemReportQuerySchema.parse({ from, to }),
    );

    expect(report.overview.users).toMatchObject({ total: 2, active: 2, locked: 0 });
    expect(report.overview.houses).toMatchObject({ total: 1, published: 1 });
    expect(report.overview.contracts.active).toBe(1);
    expect(report.overview.bills).toMatchObject({
      outstanding: 1,
      overdue: 0,
      outstandingAmount: '3000000.00',
    });
    expect(report.period).toMatchObject({
      paymentCount: 1,
      paymentAmount: '3000000.00',
      newUsers: 2,
    });

    await updateRow(sequelize, 'bills', billId, { status: 'overdue' });
    const afterOverdue = await systemService.getSystemReport({});
    expect(afterOverdue.overview.bills.overdue).toBe(1);
  });
});
