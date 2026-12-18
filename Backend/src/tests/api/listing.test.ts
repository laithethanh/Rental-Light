import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { hashPassword } from '../../services/password.service';
import { clearAccessCache } from '../../services/rbac.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createRoleAssignment,
  createUser,
  ensureLandlordProfile,
  findRoleId,
  nextSequence,
  toE164Phone,
} from '../helpers/factories';
import { bearer, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

const makeTenant = async () => {
  const phone = `093${String(nextSequence()).padStart(7, '0').slice(-7)}`;
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
  });
  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, 'tenant'),
    scopeType: 'self',
  });
  const { agent, accessToken } = await loginAs(phone, PASSWORD);
  return { userId, agent, accessToken };
};

const listingPayload = {
  category: 'phong_tro' as const,
  title: 'Cho thue phong tro gan trung tam',
  description: 'Phong rong thoang, day du tien nghi, gan cho va truong hoc.',
  price: '3000000',
  area: '25',
  address: '12 Nguyen Trai',
  provinceName: 'TP Ho Chi Minh',
  contactName: 'Nguyen Van A',
  contactPhone: '0901234567',
};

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

describe('Listing API tenant KYC scope', () => {
  it('allows a non-KYC tenant to create, update and submit an unlinked listing', async () => {
    const tenant = await makeTenant();

    const created = await tenant.agent
      .post('/api/listings')
      .set('Authorization', bearer(tenant.accessToken))
      .send(listingPayload)
      .expect(201);

    expect(created.body.data.listing.houseId).toBeNull();
    expect(created.body.data.listing.roomId).toBeNull();
    const listingId = created.body.data.listing.id as number;

    const updated = await tenant.agent
      .patch(`/api/listings/${listingId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ title: 'Cho thue phong tro moi cap nhat' })
      .expect(200);

    expect(updated.body.data.listing.title).toBe('Cho thue phong tro moi cap nhat');

    const submitted = await tenant.agent
      .post(`/api/listings/${listingId}/submit`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(409);

    expect(submitted.body.code).toBe('LISTING_INVALID_STATE');
  });

  it('still requires KYC for a listing attached to a house', async () => {
    const tenant = await makeTenant();
    const houseId = await createHouse(sequelize, tenant.userId);
    await ensureLandlordProfile(sequelize, tenant.userId, 'pending');

    const rejected = await tenant.agent
      .post('/api/listings')
      .set('Authorization', bearer(tenant.accessToken))
      .send({ ...listingPayload, houseId })
      .expect(403);

    expect(rejected.body.code).toBe('LANDLORD_KYC_REQUIRED');
  });
});
