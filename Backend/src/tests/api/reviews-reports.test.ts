import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { hashPassword } from '../../services/password.service';
import { clearAccessCache } from '../../services/rbac.service';
import { resetDatabase } from '../helpers/database';
import {
  createContract,
  createHouse,
  createRoleAssignment,
  createRoom,
  createUser,
  findRoleId,
  nextSequence,
  toE164Phone,
  updateRow,
} from '../helpers/factories';
import { bearer, createApiClient, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

const makeAccount = async (roleName: 'admin' | 'landlord' | 'tenant') => {
  const phone = `09${String(nextSequence()).padStart(8, '0').slice(-8)}`;
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
  });

  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, roleName),
    scopeType: roleName === 'admin' ? 'platform' : 'self',
  });

  const { agent, accessToken } = await loginAs(phone, PASSWORD);

  return { userId, phone, agent, accessToken };
};

const withAuth = (token: string) => ({ Authorization: bearer(token) });

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase(sequelize);
  await clearAccessCache();
});

afterAll(async () => {
  await sequelize.close();
});

describe('reviews and reports API', () => {
  it('lets a tenant review a finished contract, edit it, and lets the landlord reply once', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);
    const room = await createRoom(sequelize, house, {
      currentPeople: 1,
      status: 'full',
      paidListing: false,
      isListed: false,
    });
    const contract = await createContract(
      sequelize,
      { roomId: room, landlordId: landlord.userId, tenantId: tenant.userId },
      { status: 'finished' },
    );

    const created = await tenant.agent
      .post('/api/reviews')
      .set(withAuth(tenant.accessToken))
      .send({ contractId: contract, rating: 5, comment: 'Phòng sạch sẽ' })
      .expect(201);

    const reviewId = created.body.data.review.id as number;
    expect(created.body.data.review).toMatchObject({
      houseId: house,
      userId: tenant.userId,
      contractId: contract,
      rating: 5,
      status: 'visible',
    });

    const duplicate = await tenant.agent
      .post('/api/reviews')
      .set(withAuth(tenant.accessToken))
      .send({ contractId: contract, rating: 4, comment: 'Lần hai' })
      .expect(409);
    expect(duplicate.body.code).toBe('REVIEW_ALREADY_EXISTS');

    const updated = await tenant.agent
      .patch(`/api/reviews/${reviewId}`)
      .set(withAuth(tenant.accessToken))
      .send({ rating: 4, comment: 'Cập nhật nhận xét' })
      .expect(200);
    expect(updated.body.data.review).toMatchObject({
      rating: 4,
      comment: 'Cập nhật nhận xét',
    });

    const replied = await landlord.agent
      .post(`/api/reviews/${reviewId}/reply`)
      .set(withAuth(landlord.accessToken))
      .send({ message: 'Cảm ơn bạn đã thuê phòng' })
      .expect(201);
    expect(replied.body.data.review.landlordReply).toBe('Cảm ơn bạn đã thuê phòng');
    expect(replied.body.data.review.repliedAt).not.toBeNull();

    const secondReply = await landlord.agent
      .post(`/api/reviews/${reviewId}/reply`)
      .set(withAuth(landlord.accessToken))
      .send({ message: 'Phản hồi lần hai' })
      .expect(409);
    expect(secondReply.body.code).toBe('REVIEW_ALREADY_REPLIED');

    const publicList = await createApiClient()
      .get(`/api/public/houses/${house}/reviews`)
      .expect(200);
    expect(publicList.body.pagination.total).toBe(1);
    expect(publicList.body.summary).toEqual({ averageRating: 4, reviewCount: 1 });
    expect(publicList.body.data[0].landlordReply).toBe('Cảm ơn bạn đã thuê phòng');

    await updateRow(sequelize, 'reviews', reviewId, {
      createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
    });
    const closed = await tenant.agent
      .patch(`/api/reviews/${reviewId}`)
      .set(withAuth(tenant.accessToken))
      .send({ rating: 3 })
      .expect(422);
    expect(closed.body.code).toBe('REVIEW_EDIT_WINDOW_CLOSED');
  });

  it('moderates reviews and keeps public summaries limited to visible reviews', async () => {
    const admin = await makeAccount('admin');
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);
    const room = await createRoom(sequelize, house, {
      currentPeople: 1,
      status: 'full',
      paidListing: false,
      isListed: false,
    });
    const contract = await createContract(
      sequelize,
      { roomId: room, landlordId: landlord.userId, tenantId: tenant.userId },
      { status: 'liquidated' },
    );
    const created = await tenant.agent
      .post('/api/reviews')
      .set(withAuth(tenant.accessToken))
      .send({ contractId: contract, rating: 5 })
      .expect(201);
    const reviewId = created.body.data.review.id as number;

    const hidden = await admin.agent
      .patch(`/api/admin/reviews/${reviewId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'hidden' })
      .expect(200);
    expect(hidden.body.data.review.status).toBe('hidden');

    const publicAfterHide = await createApiClient()
      .get(`/api/public/houses/${house}/reviews`)
      .expect(200);
    expect(publicAfterHide.body.pagination.total).toBe(0);
    expect(publicAfterHide.body.summary).toEqual({ averageRating: 0, reviewCount: 0 });

    const adminList = await admin.agent
      .get('/api/admin/reviews')
      .query({ status: 'hidden', houseId: house })
      .set(withAuth(admin.accessToken))
      .expect(200);
    expect(adminList.body.pagination.total).toBe(1);

    await admin.agent
      .patch(`/api/admin/reviews/${reviewId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'visible' })
      .expect(200);
    const publicAfterShow = await createApiClient()
      .get(`/api/public/houses/${house}/reviews`)
      .expect(200);
    expect(publicAfterShow.body.summary).toEqual({ averageRating: 5, reviewCount: 1 });
  });

  it('creates reports once per target and enforces moderation transitions', async () => {
    const admin = await makeAccount('admin');
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);

    const created = await tenant.agent
      .post('/api/reports')
      .set(withAuth(tenant.accessToken))
      .send({
        targetType: 'house',
        targetId: house,
        reason: 'fraud',
        description: 'Thông tin không đúng',
      })
      .expect(201);
    const reportId = created.body.data.report.id as number;
    expect(created.body.data.report).toMatchObject({
      reporterId: tenant.userId,
      targetType: 'house',
      targetId: house,
      reason: 'fraud',
      status: 'open',
    });

    const duplicate = await tenant.agent
      .post('/api/reports')
      .set(withAuth(tenant.accessToken))
      .send({ targetType: 'house', targetId: house, reason: 'spam' })
      .expect(409);
    expect(duplicate.body.code).toBe('REPORT_ALREADY_SUBMITTED');

    const selfReport = await tenant.agent
      .post('/api/reports')
      .set(withAuth(tenant.accessToken))
      .send({ targetType: 'user', targetId: tenant.userId, reason: 'other' })
      .expect(422);
    expect(selfReport.body.code).toBe('REPORT_TARGET_INVALID');

    const missingTarget = await tenant.agent
      .post('/api/reports')
      .set(withAuth(tenant.accessToken))
      .send({ targetType: 'house', targetId: house + 999, reason: 'other' })
      .expect(422);
    expect(missingTarget.body.code).toBe('REPORT_TARGET_INVALID');

    const list = await admin.agent
      .get('/api/admin/reports')
      .query({ status: 'open' })
      .set(withAuth(admin.accessToken))
      .expect(200);
    expect(list.body.pagination.total).toBe(1);

    const detail = await admin.agent
      .get(`/api/admin/reports/${reportId}`)
      .set(withAuth(admin.accessToken))
      .expect(200);
    expect(detail.body.data.report.id).toBe(reportId);

    const invalid = await admin.agent
      .patch(`/api/admin/reports/${reportId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'resolved' })
      .expect(409);
    expect(invalid.body.code).toBe('STATE_CONFLICT');

    const reviewing = await admin.agent
      .patch(`/api/admin/reports/${reportId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'reviewing', note: 'Đang xác minh' })
      .expect(200);
    expect(reviewing.body.data.report).toMatchObject({
      status: 'reviewing',
      handledBy: admin.userId,
    });

    const resolved = await admin.agent
      .patch(`/api/admin/reports/${reportId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'resolved', note: 'Đã xử lý' })
      .expect(200);
    expect(resolved.body.data.report.status).toBe('resolved');
    expect(resolved.body.data.report.handledAt).not.toBeNull();
  });
});
