import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { QueryTypes } from 'sequelize';

import { sequelize } from '../../config/database';
import * as propertyService from '../../services/property.service';
import { resetDatabase } from '../helpers/database';
import {
  createContract,
  createDeposit,
  createHouse,
  createRentalRequest,
  createRoom,
  createService,
  createUser,
  insertRow,
} from '../helpers/factories';

const context = { ipAddress: '127.0.0.1', userAgent: 'vitest' } as never;

const listingStatusOf = async (houseId: number): Promise<string> => {
  const rows = await sequelize.query<{ listingStatus: string }>(
    'SELECT listingStatus FROM houses WHERE id = ?',
    { replacements: [houseId], type: QueryTypes.SELECT },
  );

  return rows[0]?.listingStatus ?? '';
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('property service against the database', () => {
  it('maps duplicate slug, room-number and service-name unique constraints', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'draft', slug: 'dup-slug' });
    await createRoom(sequelize, houseId, { roomNumber: 'A-101' });
    await createService(sequelize, houseId, { name: 'Water' });

    await expect(propertyService.createHouse(landlordId, {
      name: 'Another house',
      slug: 'dup-slug',
      address: '1 Test Street',
      provinceName: 'Hồ Chí Minh',
    } as never, context)).rejects.toMatchObject({ code: 'HOUSE_SLUG_TAKEN' });

    await expect(propertyService.createRoom(landlordId, houseId, {
      roomNumber: 'A-101',
      priceRoom: '3000000.00',
    } as never, context)).rejects.toMatchObject({ code: 'ROOM_NUMBER_TAKEN' });

    await expect(propertyService.createHouseService(landlordId, houseId, {
      name: 'Water',
      unit: 'm3',
      price: '100.00',
    } as never, context)).rejects.toMatchObject({ code: 'SERVICE_NAME_TAKEN' });
  });

  it('rejects content changes while a house listing is published', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });

    await expect(
      propertyService.updateHouse(landlordId, houseId, { name: 'Renamed house' } as never, context),
    ).rejects.toMatchObject({ code: 'STATE_CONFLICT' });

    expect(await listingStatusOf(houseId)).toBe('published');
  });

  it('does not submit an incomplete listing and leaves the status untouched', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'draft' });

    await expect(propertyService.submitHouseForReview(landlordId, houseId, context)).rejects.toMatchObject({
      code: 'LISTING_NOT_SUBMITTABLE',
    });

    expect(await listingStatusOf(houseId)).toBe('draft');
  });

  it('blocks house deletion while an active contract or held deposit references a room', async () => {
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId);
    const roomId = await createRoom(sequelize, houseId);

    await createContract(sequelize, { roomId, landlordId, tenantId }, { status: 'active' });
    await sequelize.query('UPDATE rooms SET deletedAt = NOW() WHERE id = ?', { replacements: [roomId] });

    await expect(propertyService.deleteHouse(landlordId, houseId, context)).rejects.toMatchObject({
      code: 'HOUSE_DELETE_BLOCKED',
    });

    await sequelize.query("UPDATE contracts SET status = 'finished' WHERE roomId = ?", { replacements: [roomId] });
    await createDeposit(sequelize, { userId: tenantId, roomId }, { status: 'held' });

    await expect(propertyService.deleteHouse(landlordId, houseId, context)).rejects.toMatchObject({
      code: 'HOUSE_DELETE_BLOCKED',
    });
  });

  it('blocks room deletion when a pending rental request exists', async () => {
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'draft' });
    const roomId = await createRoom(sequelize, houseId);

    await createRentalRequest(sequelize, { userId: tenantId, roomId }, { status: 'pending' });

    await expect(propertyService.deleteRoom(landlordId, roomId, context)).rejects.toMatchObject({
      code: 'ROOM_DELETE_BLOCKED',
    });
  });

  it('enforces one price-history row per service and effective date', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'draft' });
    const serviceId = await createService(sequelize, houseId, { name: 'Electricity', price: '100.00' });

    await insertRow(sequelize, 'service_price_history', {
      serviceId,
      price: '100.00',
      effectiveFrom: '2026-01-01',
      changedBy: landlordId,
    });

    await expect(propertyService.addServicePrice(landlordId, serviceId, {
      price: '120.00',
      effectiveFrom: '2026-01-01',
    } as never, context)).rejects.toMatchObject({ code: 'SERVICE_PRICE_DATE_TAKEN' });
  });
});
