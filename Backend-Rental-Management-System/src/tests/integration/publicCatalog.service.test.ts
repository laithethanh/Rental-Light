import { QueryTypes } from 'sequelize';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../services/media/cloudinary.client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/media/cloudinary.client')>();
  return {
    ...actual,
    buildMediaUrl: (media: { publicId: string }) => `https://cdn.test/${media.publicId}`,
  };
});

import { env } from '../../config/env';
import { sequelize } from '../../config/database';
import { addFavorite, listFavorites, removeFavorite } from '../../services/favorite.service';
import {
  getHouseDetail,
  getRoomDetail,
  getSitemap,
  listAmenities,
  searchHouses,
} from '../../services/public.service';
import { publicSearchQuerySchema } from '../../validators/public.validator';
import { resetDatabase } from '../helpers/database';
import {
  createContract,
  createDeposit,
  createFavorite,
  createHouse,
  createHouseImage,
  createMediaAsset,
  createRentalRequest,
  createRoom,
  createRoomAmenity,
  createRoomImage,
  createUser,
  updateRow,
} from '../helpers/factories';

const search = (input: Record<string, unknown>) =>
  searchHouses(publicSearchQuerySchema.parse(input));

const publicEnv = env.public as unknown as { includePartiallyRented: boolean };

const countFavorites = async (userId: number): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(
    'SELECT COUNT(*) AS total FROM favorites WHERE userId = ?',
    { replacements: [userId], type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.total ?? 0);
};

const seedAmenityIds = async (limit: number): Promise<number[]> => {
  const rows = await sequelize.query<{ id: number }>(
    'SELECT id FROM amenities ORDER BY id LIMIT ?',
    { replacements: [limit], type: QueryTypes.SELECT },
  );

  return rows.map((row) => Number(row.id));
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('public house search against the database', () => {
  it('returns only published houses with an active landlord and a bookable room', async () => {
    const landlordId = await createUser(sequelize);
    const publishedId = await createHouse(sequelize, landlordId, {
      name: 'Alpha House',
      listingStatus: 'published',
    });
    await createRoom(sequelize, publishedId);

    const draftId = await createHouse(sequelize, landlordId, {
      name: 'Draft House',
      listingStatus: 'draft',
    });
    await createRoom(sequelize, draftId);

    const lockedLandlordId = await createUser(sequelize, { status: 'locked' });
    const lockedHouseId = await createHouse(sequelize, lockedLandlordId, {
      name: 'Locked House',
      listingStatus: 'published',
    });
    await createRoom(sequelize, lockedHouseId);

    const fullHouseId = await createHouse(sequelize, landlordId, {
      name: 'Full House',
      listingStatus: 'published',
    });
    await createRoom(sequelize, fullHouseId, { status: 'full' });

    const result = await search({});

    expect(result.items.map((item) => item.id)).toEqual([publishedId]);
    expect(result.items[0]).toMatchObject({
      name: 'Alpha House',
      availableRoomCount: 1,
      minPrice: '3000000.00',
    });
  });

  it('excludes rooms held by an active contract or a held deposit', async () => {
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);

    const contractedHouseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });
    const contractedRoomId = await createRoom(sequelize, contractedHouseId);
    await createContract(sequelize, { roomId: contractedRoomId, landlordId, tenantId }, { status: 'active' });

    const depositedHouseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });
    const depositedRoomId = await createRoom(sequelize, depositedHouseId);
    await createDeposit(sequelize, { userId: tenantId, roomId: depositedRoomId }, { status: 'held' });

    const result = await search({});

    expect(result.items).toEqual([]);
  });

  it('applies text, location, price, area and amenity filters', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, {
      name: 'Sunrise Apartment',
      address: '12 Le Loi',
      listingStatus: 'published',
    });
    await updateRow(sequelize, 'houses', houseId, {
      districtCode: '760',
      wardCode: '26734',
    });
    const roomId = await createRoom(sequelize, houseId, {
      priceRoom: '3000000.00',
    });
    await updateRow(sequelize, 'rooms', roomId, { area: '25.00' });
    const [firstAmenity, secondAmenity] = await seedAmenityIds(2);
    if (firstAmenity === undefined || secondAmenity === undefined) {
      throw new Error('Seed amenities missing');
    }
    await createRoomAmenity(sequelize, { roomId, amenityId: firstAmenity });
    await createRoomAmenity(sequelize, { roomId, amenityId: secondAmenity });

    const matching = await search({
      q: 'sunrise',
      provinceCode: '79',
      districtCode: '760',
      wardCode: '26734',
      minPrice: '1000000',
      maxPrice: '4000000',
      minArea: '20',
      maxArea: '30',
      amenities: [firstAmenity, secondAmenity],
    });
    expect(matching.items.map((item) => item.id)).toEqual([houseId]);

    const notMatching = await search({
      q: 'sunrise',
      amenities: [firstAmenity, secondAmenity],
      maxPrice: '2000000',
    });
    expect(notMatching.items).toEqual([]);

    const missingAmenity = await search({ q: 'sunrise', amenities: [firstAmenity, 999999] });
    expect(missingAmenity.items).toEqual([]);
  });

  it('paginates with a stable cursor', async () => {
    const landlordId = await createUser(sequelize);
    const firstHouseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });
    await createRoom(sequelize, firstHouseId);
    const secondHouseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });
    await createRoom(sequelize, secondHouseId);

    const pageOne = await search({ limit: 1 });
    expect(pageOne.items).toHaveLength(1);
    expect(pageOne.nextCursor).not.toBeNull();

    const pageTwo = await search({ limit: 1, cursor: pageOne.nextCursor as string });
    expect(pageTwo.items).toHaveLength(1);
    expect(pageTwo.items[0]?.id).not.toBe(pageOne.items[0]?.id);
    expect(pageTwo.nextCursor).toBeNull();
  });

  it('honors the include-partially-rented setting', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });
    await createRoom(sequelize, houseId, { status: 'partially_rented', currentPeople: 1, maxPeople: 3 });

    expect((await search({})).items).toEqual([]);

    publicEnv.includePartiallyRented = true;
    try {
      expect((await search({})).items.map((item) => item.id)).toEqual([houseId]);
    } finally {
      publicEnv.includePartiallyRented = false;
    }
  });
});

describe('public house and room detail against the database', () => {
  it('locks private fields for anonymous viewers and reveals them to the owner', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { slug: 'locked-house', listingStatus: 'published' });
    const roomId = await createRoom(sequelize, houseId);
    const mediaId = await createMediaAsset(sequelize, landlordId, { purpose: 'house' });
    await createHouseImage(sequelize, houseId, mediaId, { isPrimary: true });

    const anonymous = await getHouseDetail('locked-house', undefined, '1.2.3.4', 'Mozilla/5.0');
    expect(anonymous.locked).toBe(true);
    expect(anonymous.house.location.address).toBeNull();
    expect(anonymous.house.landlord.phone).toBeNull();
    expect(anonymous.images[0]?.url).toMatch(/^https:\/\/cdn\.test\/test\/house\//);
    expect(anonymous.rooms.map((room) => room.id)).toEqual([roomId]);

    const owner = await getHouseDetail('locked-house', landlordId, '1.2.3.4', 'Mozilla/5.0');
    expect(owner.locked).toBe(false);
    expect(owner.house.location.address).not.toBeNull();
    expect(owner.house.landlord.phone).not.toBeNull();
  });

  it('unlocks a house for a tenant with a confirmed rental request', async () => {
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { slug: 'request-house', listingStatus: 'published' });
    const roomId = await createRoom(sequelize, houseId);
    await createRentalRequest(sequelize, { userId: tenantId, roomId }, { status: 'confirmed' });

    const stranger = await getHouseDetail('request-house', await createUser(sequelize), '1.2.3.4', 'Mozilla/5.0');
    expect(stranger.locked).toBe(true);

    const tenant = await getHouseDetail('request-house', tenantId, '1.2.3.4', 'Mozilla/5.0');
    expect(tenant.locked).toBe(false);
  });

  it('serves room detail with amenities and services and unlocks it for the owner', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });
    const roomId = await createRoom(sequelize, houseId);
    const mediaId = await createMediaAsset(sequelize, landlordId, { purpose: 'room' });
    await createRoomImage(sequelize, roomId, mediaId, { isPrimary: true });
    const [amenityId] = await seedAmenityIds(1);
    if (amenityId === undefined) throw new Error('Seed amenities missing');
    await createRoomAmenity(sequelize, { roomId, amenityId });
    await sequelize.query(
      "INSERT INTO services (houseId, name, unit, price, calcType, isActive) VALUES (?, 'Electricity', 'kWh', '3500.00', 'meter', 1)",
      { replacements: [houseId] },
    );
    const serviceRows = await sequelize.query<{ id: number }>(
      'SELECT id FROM services WHERE houseId = ? LIMIT 1',
      { replacements: [houseId], type: QueryTypes.SELECT },
    );
    const serviceId = Number(serviceRows[0]?.id);
    await sequelize.query(
      'INSERT INTO room_services (roomId, serviceId, houseId, quantity) VALUES (?, ?, ?, ?)',
      { replacements: [roomId, serviceId, houseId, '2.00'] },
    );

    const anonymous = await getRoomDetail(roomId, undefined);
    expect(anonymous.locked).toBe(true);
    expect(anonymous.house.location.address).toBeNull();
    expect(anonymous.amenities.map((amenity) => amenity.id)).toEqual([amenityId]);
    expect(anonymous.services[0]).toMatchObject({ name: 'Electricity', quantity: '2.00' });

    const owner = await getRoomDetail(roomId, landlordId);
    expect(owner.locked).toBe(false);
  });

  it('reports missing or non-public houses and rooms', async () => {
    const landlordId = await createUser(sequelize);
    const draftHouseId = await createHouse(sequelize, landlordId, { slug: 'draft-house', listingStatus: 'draft' });
    const draftRoomId = await createRoom(sequelize, draftHouseId);

    await expect(getHouseDetail('draft-house', undefined, '1.2.3.4', 'Mozilla/5.0')).rejects.toMatchObject({
      code: 'HOUSE_NOT_FOUND',
    });
    await expect(getRoomDetail(draftRoomId, undefined)).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });
  });
});

describe('public favorites against the database', () => {
  it('adds idempotently, lists the favorite and removes it', async () => {
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });
    const roomId = await createRoom(sequelize, houseId);
    const mediaId = await createMediaAsset(sequelize, landlordId, { purpose: 'room' });
    await createRoomImage(sequelize, roomId, mediaId, { isPrimary: true });

    await addFavorite(tenantId, roomId);
    await addFavorite(tenantId, roomId);
    expect(await countFavorites(tenantId)).toBe(1);

    const listed = await listFavorites(tenantId);
    expect(listed.rooms).toHaveLength(1);
    expect(listed.rooms[0]).toMatchObject({ id: roomId });
    expect(listed.rooms[0]?.primaryImageUrl).toMatch(/^https:\/\/cdn\.test\/test\/room\//);

    await removeFavorite(tenantId, roomId);
    expect(await countFavorites(tenantId)).toBe(0);
    await expect(listFavorites(tenantId)).resolves.toEqual({ rooms: [] });
  });

  it('hides favorites that stop being publicly bookable', async () => {
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });
    const roomId = await createRoom(sequelize, houseId);
    await createFavorite(sequelize, { userId: tenantId, roomId });

    expect((await listFavorites(tenantId)).rooms).toHaveLength(1);

    await updateRow(sequelize, 'rooms', roomId, { status: 'full' });

    expect((await listFavorites(tenantId)).rooms).toEqual([]);
  });

  it('rejects favoriting a room that is not publicly bookable', async () => {
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'draft' });
    const roomId = await createRoom(sequelize, houseId);

    await expect(addFavorite(tenantId, roomId)).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });
  });
});

describe('public catalog and sitemap against the database', () => {
  it('lists the seeded amenity catalog', async () => {
    const result = await listAmenities();

    expect(result.amenities.length).toBeGreaterThan(0);
    expect(result.amenities[0]).toEqual(
      expect.objectContaining({ id: expect.any(Number), name: expect.any(String) }),
    );
  });

  it('builds the sitemap from published houses and bookable rooms only', async () => {
    const landlordId = await createUser(sequelize);
    const publishedId = await createHouse(sequelize, landlordId, {
      slug: 'published-house',
      listingStatus: 'published',
    });
    const publishedRoomId = await createRoom(sequelize, publishedId);
    const draftId = await createHouse(sequelize, landlordId, {
      slug: 'draft-house',
      listingStatus: 'draft',
    });
    const draftRoomId = await createRoom(sequelize, draftId);

    const sitemap = await getSitemap();

    expect(sitemap.houses.map((house) => house.url)).toContain(
      `${env.public.webBaseUrl}/houses/published-house`,
    );
    expect(sitemap.houses.map((house) => house.url)).not.toContain(
      `${env.public.webBaseUrl}/houses/draft-house`,
    );
    expect(sitemap.rooms.map((room) => room.url)).toContain(
      `${env.public.webBaseUrl}/rooms/${publishedRoomId}`,
    );
    expect(sitemap.rooms.map((room) => room.url)).not.toContain(
      `${env.public.webBaseUrl}/rooms/${draftRoomId}`,
    );
  });
});

afterEach(() => {
  publicEnv.includePartiallyRented = false;
});
