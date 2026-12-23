import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import * as listingService from '../../services/listing.service';
import { resetDatabase } from '../helpers/database';
import {
  createAmenity,
  createHouse,
  createRoom,
  createRoomAmenity,
  createUser,
  nextSequence,
} from '../helpers/factories';

const baseInput = {
  category: 'phong_tro' as const,
  title: 'Cho thue phong tro co day du tien ich',
  description: 'Phong rong thoang, day du tien nghi, gan cho va truong hoc.',
  price: '3000000',
  area: '25',
  address: '12 Nguyen Trai',
  provinceName: 'TP Ho Chi Minh',
  contactName: 'Nguyen Van A',
  contactPhone: '0901234567',
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('listing source amenities inheritance', () => {
  it('copies room amenities when creating and updating a room listing', async () => {
    const ownerId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, ownerId, { listingStatus: 'published' });
    const roomId = await createRoom(sequelize, houseId, { paidListing: false });
    const wifiName = `Wi-Fi ${nextSequence()}`;
    const wifiId = await createAmenity(sequelize, { name: wifiName, icon: 'wifi' });
    const parkingId = await createAmenity(sequelize, { name: `Cho do xe ${nextSequence()}`, icon: 'car' });
    const otherId = await createAmenity(sequelize, { name: `Thang may ${nextSequence()}`, icon: null });
    await createRoomAmenity(sequelize, { roomId, amenityId: wifiId });
    await createRoomAmenity(sequelize, { roomId, amenityId: parkingId });

    const created = await listingService.createListing(ownerId, {
      ...baseInput,
      houseId,
      roomId,
      amenities: [otherId],
    });

    expect(created.roomId).toBe(roomId);
    expect(created.amenities.map((amenity) => amenity.id).sort()).toEqual(
      [wifiId, parkingId].sort(),
    );

    await createRoomAmenity(sequelize, { roomId, amenityId: otherId });

    const updated = await listingService.updateListing(ownerId, created.id, {
      title: 'Cho thue phong tro cap nhat',
      amenities: [parkingId],
    });

    expect(updated.amenities.map((amenity) => amenity.id).sort()).toEqual(
      [wifiId, parkingId, otherId].sort(),
    );

    const sources = await listingService.listListingSources(ownerId);
    const houses = sources.houses as Array<{
      id: number;
      rooms: Array<{
        id: number;
        amenities: Array<{ id: number; name: string; icon: string | null }>;
      }>;
    }>;
    const sourceRoom = houses
      .find((house) => house.id === houseId)
      ?.rooms.find((room) => room.id === roomId);

    expect(sourceRoom?.amenities.map((amenity) => amenity.id).sort()).toEqual(
      [wifiId, parkingId, otherId].sort(),
    );
    expect(sourceRoom?.amenities).toContainEqual({
      id: wifiId,
      name: wifiName,
      icon: 'wifi',
    });
  });

  it('keeps manual amenities when the listing is attached to a house only', async () => {
    const ownerId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, ownerId, { listingStatus: 'published' });
    const roomId = await createRoom(sequelize, houseId, { paidListing: false });
    const wifiId = await createAmenity(sequelize, { name: `Wi-Fi ${nextSequence()}` });
    const otherId = await createAmenity(sequelize, { name: `Thang may ${nextSequence()}` });
    await createRoomAmenity(sequelize, { roomId, amenityId: otherId });

    const created = await listingService.createListing(ownerId, {
      ...baseInput,
      houseId,
      amenities: [wifiId],
    });

    expect(created.roomId).toBeNull();
    expect(created.amenities.map((amenity) => amenity.id)).toEqual([wifiId]);

    const updated = await listingService.updateListing(ownerId, created.id, {
      amenities: [],
    });

    expect(updated.amenities).toEqual([]);
  });
});
