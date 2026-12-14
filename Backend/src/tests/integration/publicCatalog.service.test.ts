import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../services/media/cloudinary.client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/media/cloudinary.client')>();
  return {
    ...actual,
    buildMediaUrl: (media: { publicId: string }) => `https://cdn.test/${media.publicId}`,
  };
});

import { env } from '../../config/env';
import { sequelize } from '../../config/database';
import {
  addFavorite,
  getPublicListingDetail,
  listFavoriteListings,
  removeFavorite,
  searchPublicListings,
} from '../../services/listing.service';
import { getSitemap, listAmenities } from '../../services/public.service';
import { resetDatabase } from '../helpers/database';
import {
  createContract,
  createDeposit,
  createHouse,
  createListing,
  createRoom,
  createUser,
  updateRow,
} from '../helpers/factories';

const search = (input: Record<string, unknown> = {}) =>
  searchPublicListings({
    page: 1,
    limit: 20,
    sort: 'newest',
    ...input,
  } as Parameters<typeof searchPublicListings>[0]);

const publicEnv = env.public as unknown as { includePartiallyRented: boolean };

const countFavoriteRows = async (userId: number): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(
    'SELECT COUNT(*) AS total FROM listing_favorites WHERE userId = ?',
    { replacements: [userId], type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.total ?? 0);
};

const publish = async (
  landlordId: number,
  input: {
    slug: string;
    title?: string;
    houseId?: number;
    roomId?: number;
    status?: 'published' | 'expired' | 'draft';
    price?: string;
  },
): Promise<number> =>
  createListing(sequelize, landlordId, {
    slug: input.slug,
    title: input.title ?? input.slug,
    houseId: input.houseId ?? null,
    roomId: input.roomId ?? null,
    status: input.status ?? 'published',
    price: input.price,
    publishedAt: new Date(),
  });

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('public listing catalog against the database', () => {
  it('returns published listings with an active landlord and a bookable room', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });
    const roomId = await createRoom(sequelize, houseId, {
      priceRoom: '3400000.00',
      paidListing: false,
    });
    const listingId = await publish(landlordId, {
      slug: 'alpha-listing',
      title: 'Alpha Listing',
      houseId,
      roomId,
      price: '2400000.00',
    });

    const draftHouse = await createHouse(sequelize, landlordId, { listingStatus: 'draft' });
    const draftRoom = await createRoom(sequelize, draftHouse, { paidListing: false });
    await publish(landlordId, {
      slug: 'draft-house-listing',
      houseId: draftHouse,
      roomId: draftRoom,
    });

    const lockedLandlord = await createUser(sequelize, { status: 'locked' });
    const lockedHouse = await createHouse(sequelize, lockedLandlord, {
      listingStatus: 'published',
    });
    const lockedRoom = await createRoom(sequelize, lockedHouse, { paidListing: false });
    await publish(lockedLandlord, {
      slug: 'locked-listing',
      houseId: lockedHouse,
      roomId: lockedRoom,
    });

    const freeListingId = await publish(landlordId, {
      slug: 'free-listing',
      title: 'Free Listing',
    });

    const result = await search();

    const ids = result.items.map((item) => item.id);
    expect(ids).toContain(listingId);
    expect(ids).toContain(freeListingId);
    expect(ids).not.toContain(undefined);
    expect(ids).toHaveLength(2);

    const alpha = result.items.find((item) => item.id === listingId);
    expect(alpha).toMatchObject({
      slug: 'alpha-listing',
      price: '3400000.00',
      status: 'published',
      expired: false,
    });
    expect(result.pagination).toMatchObject({ total: 2, totalPages: 1 });
  });

  it('orders expired listings after active ones so they fall on the last pages', async () => {
    const landlordId = await createUser(sequelize);
    await publish(landlordId, { slug: 'active-one', title: 'Active' });
    await publish(landlordId, { slug: 'expired-one', title: 'Expired', status: 'expired' });

    const firstPage = await search({ limit: 1, page: 1 });
    expect(firstPage.items.map((item) => item.slug)).toEqual(['active-one']);

    const lastPage = await search({ limit: 1, page: 2 });
    expect(lastPage.items.map((item) => item.slug)).toEqual(['expired-one']);
  });

  it('puts VIP first, then normal, each ordered by furthest expiry first', async () => {
    const landlordId = await createUser(sequelize);
    const base = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const publishTiered = (
      slug: string,
      tier: 'normal' | 'vip',
      daysLeft: number,
    ): Promise<number> =>
      createListing(sequelize, landlordId, {
        slug,
        title: slug,
        status: 'published',
        tier,
        publishedAt: new Date(base),
        expiresAt: new Date(base + daysLeft * day),
      });

    await publishTiered('normal-soon', 'normal', 5);
    await publishTiered('normal-far', 'normal', 20);
    await publishTiered('vip-soon', 'vip', 3);
    await publishTiered('vip-far', 'vip', 30);

    const order = (await search()).items.map((item) => item.slug);

    expect(order).toEqual(['vip-far', 'vip-soon', 'normal-far', 'normal-soon']);
  });

  it('excludes rooms held by an active contract, a held deposit, or a full room', async () => {
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });

    const contractedRoomId = await createRoom(sequelize, houseId, { paidListing: false });
    await createContract(
      sequelize,
      { roomId: contractedRoomId, landlordId, tenantId },
      { status: 'active' },
    );
    const contractedListingId = await publish(landlordId, {
      slug: 'contracted-listing',
      houseId,
      roomId: contractedRoomId,
    });

    const depositedRoomId = await createRoom(sequelize, houseId, { paidListing: false });
    await createDeposit(sequelize, { userId: tenantId, roomId: depositedRoomId }, { status: 'held' });
    const depositedListingId = await publish(landlordId, {
      slug: 'deposited-listing',
      houseId,
      roomId: depositedRoomId,
    });

    const fullRoomId = await createRoom(sequelize, houseId, {
      status: 'full',
      paidListing: false,
    });
    const fullListingId = await publish(landlordId, {
      slug: 'full-listing',
      houseId,
      roomId: fullRoomId,
    });

    const availableRoomId = await createRoom(sequelize, houseId, { paidListing: false });
    const availableListingId = await publish(landlordId, {
      slug: 'available-listing',
      houseId,
      roomId: availableRoomId,
    });

    const ids = (await search()).items.map((item) => item.id);

    expect(ids).toContain(availableListingId);
    expect(ids).not.toContain(contractedListingId);
    expect(ids).not.toContain(depositedListingId);
    expect(ids).not.toContain(fullListingId);

    if (publicEnv.includePartiallyRented) {
      const partiallyRentedRoomId = await createRoom(sequelize, houseId, {
        status: 'partially_rented',
        paidListing: false,
      });
      const partiallyRentedListingId = await publish(landlordId, {
        slug: 'partially-rented-listing',
        houseId,
        roomId: partiallyRentedRoomId,
      });
      const withPartiallyRented = (await search()).items.map((item) => item.id);
      expect(withPartiallyRented).toContain(partiallyRentedListingId);
    }
  });

  it('returns listing detail with room context and masks contact when expired', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, {
      name: 'Sunrise House',
      slug: 'sunrise-house',
      listingStatus: 'published',
      allowDirectPayment: false,
    });
    const roomId = await createRoom(sequelize, houseId, {
      roomNumber: 'S-301',
      paidListing: false,
    });
    await publish(landlordId, {
      slug: 'sunrise-listing',
      title: 'Sunrise Listing',
      houseId,
      roomId,
    });

    const detail = await getPublicListingDetail('sunrise-listing', undefined);
    expect(detail.listing).toMatchObject({
      slug: 'sunrise-listing',
      expired: false,
      contact: { phone: '0900000000' },
      isFavorite: false,
    });
    expect(detail.room).toMatchObject({
      id: roomId,
      roomNumber: 'S-301',
      houseName: 'Sunrise House',
      houseSlug: 'sunrise-house',
      allowDirectPayment: false,
    });

    await publish(landlordId, {
      slug: 'expired-listing',
      houseId,
      roomId,
      status: 'expired',
    });

    const expired = await getPublicListingDetail('expired-listing', undefined);
    expect(expired.listing).toMatchObject({
      expired: true,
      contact: { name: null, phone: null },
    });
    expect(expired.listing.expiredWarning).toBeTruthy();
    expect(expired.room).toMatchObject({ id: roomId });
  });

  it('returns a null room for free listings and hides unavailable rooms from detail', async () => {
    const landlordId = await createUser(sequelize);
    await publish(landlordId, { slug: 'free-detail', title: 'Free Detail' });
    const free = await getPublicListingDetail('free-detail', undefined);
    expect(free.room).toBeNull();

    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });
    const roomId = await createRoom(sequelize, houseId, { paidListing: false });
    await publish(landlordId, { slug: 'gone-listing', houseId, roomId });
    await updateRow(sequelize, 'rooms', roomId, { status: 'full' });

    await expect(getPublicListingDetail('gone-listing', undefined)).rejects.toMatchObject({
      code: 'LISTING_NOT_FOUND',
    });
  });
});

describe('listing favorites against the database', () => {
  it('adds favorites idempotently and removes them', async () => {
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);
    const listingId = await publish(landlordId, { slug: 'fav-listing', title: 'Fav Listing' });

    await addFavorite(tenantId, listingId);
    await addFavorite(tenantId, listingId);
    expect(await countFavoriteRows(tenantId)).toBe(1);

    expect((await listFavoriteListings(tenantId)).listings.map((item) => item.id)).toEqual([
      listingId,
    ]);

    await removeFavorite(tenantId, listingId);
    await removeFavorite(tenantId, listingId);
    expect(await countFavoriteRows(tenantId)).toBe(0);
    expect((await listFavoriteListings(tenantId)).listings).toEqual([]);
  });

  it('drops favorites whose room is no longer bookable or whose listing is gone', async () => {
    const landlordId = await createUser(sequelize);
    const tenantId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });
    const roomId = await createRoom(sequelize, houseId, { paidListing: false });
    const bookableId = await publish(landlordId, { slug: 'bookable-fav', houseId, roomId });
    const hiddenId = await publish(landlordId, { slug: 'hidden-fav', title: 'Hidden Fav' });

    await addFavorite(tenantId, bookableId);
    await addFavorite(tenantId, hiddenId);

    await updateRow(sequelize, 'rooms', roomId, { status: 'full' });
    await updateRow(sequelize, 'listings', hiddenId, { status: 'hidden' });

    expect((await listFavoriteListings(tenantId)).listings).toEqual([]);
    expect(await countFavoriteRows(tenantId)).toBe(2);
  });
});

describe('public support data against the database', () => {
  it('lists amenities once each', async () => {
    const amenities = await listAmenities();
    expect(amenities.amenities.length).toBeGreaterThan(0);
    const ids = amenities.amenities.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('builds the sitemap from published listings only', async () => {
    const landlordId = await createUser(sequelize);
    await publish(landlordId, { slug: 'sitemap-live' });
    await publish(landlordId, { slug: 'sitemap-hidden', status: 'draft' });

    const sitemap = await getSitemap();
    const urls = sitemap.listings.map((item) => item.url);

    expect(urls.some((url) => url.endsWith('/tin/sitemap-live'))).toBe(true);
    expect(urls.some((url) => url.endsWith('/tin/sitemap-hidden'))).toBe(false);
  });
});
