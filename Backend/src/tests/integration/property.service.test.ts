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

const propertyTypeOf = async (table: 'houses' | 'rooms', id: number): Promise<string> => {
  const rows = await sequelize.query<{ propertyType: string }>(
    `SELECT propertyType FROM ${table} WHERE id = ?`,
    { replacements: [id], type: QueryTypes.SELECT },
  );

  return rows[0]?.propertyType ?? '';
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

  it('resets a published house to draft when its content changes', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });

    const updated = await propertyService.updateHouse(
      landlordId,
      houseId,
      { name: 'Renamed house' } as never,
      context,
    );

    expect(updated.name).toBe('Renamed house');
    expect(await listingStatusOf(houseId)).toBe('draft');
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

  it('inherits the house property type for new rooms and ignores caller-supplied types', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, {
      listingStatus: 'draft',
      propertyType: 'can_ho_chung_cu',
    });

    const created = await propertyService.createRoom(landlordId, houseId, {
      roomNumber: 'B-201',
      priceRoom: '4000000.00',
      propertyType: 'o_ghep',
    } as never, context);

    expect(created.propertyType).toBe('can_ho_chung_cu');
    expect(await propertyTypeOf('rooms', Number(created.id))).toBe('can_ho_chung_cu');
  });

  it('cascades property type changes to active rooms only and logs the update', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, {
      listingStatus: 'draft',
      propertyType: 'phong_tro',
    });
    const activeRoomId = await createRoom(sequelize, houseId, { paidListing: false });
    const deletedRoomId = await createRoom(sequelize, houseId, { paidListing: false });
    await sequelize.query('UPDATE rooms SET deletedAt = NOW() WHERE id = ?', {
      replacements: [deletedRoomId],
    });

    await propertyService.updateHouse(landlordId, houseId, {
      propertyType: 'can_ho_dich_vu',
    } as never, context);

    expect(await propertyTypeOf('houses', houseId)).toBe('can_ho_dich_vu');
    expect(await propertyTypeOf('rooms', activeRoomId)).toBe('can_ho_dich_vu');
    expect(await propertyTypeOf('rooms', deletedRoomId)).toBe('phong_tro');

    const logs = await sequelize.query<{ newData: string | Record<string, unknown> }>(
      "SELECT newData FROM activity_logs WHERE entityType = 'house' AND entityId = ? AND actionType = 'house.update'",
      { replacements: [houseId], type: QueryTypes.SELECT },
    );
    const newData = typeof logs[0]?.newData === 'string'
      ? JSON.parse(logs[0].newData) as Record<string, unknown>
      : logs[0]?.newData;
    expect(newData).toMatchObject({
      propertyType: 'can_ho_dich_vu',
      syncedRooms: 1,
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
