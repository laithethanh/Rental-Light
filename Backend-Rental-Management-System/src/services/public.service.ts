import { env } from '../config/env';
import { PERMISSION_CODES } from '../constants/rbac';
import { matchingPermissionGrants } from '../middleware/permissionPolicy';
import * as repository from '../repositories/public.repository';
import type {
  PublicHouseDetailRow,
  PublicHouseRow,
  PublicRoomRow,
  PublicRoomServiceRow,
} from '../repositories/public.repository';
import { appError } from '../utils/AppError';
import { resolveMediaUrls } from './media/media.service';
import { getOrSetPublicCache } from './publicCatalogCache.service';
import { getAccessSnapshot } from './rbac.service';
import { recordHouseView } from './viewCount.service';
import type { PublicSearchQuery } from '../validators/public.validator';

const asBoolean = (value: number | boolean): boolean => value === true || value === 1;

const toDbDateTime = (value: Date | string): string => {
  const date =
    value instanceof Date
      ? value
      : new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value.replace(' ', 'T')}Z`);
  return date.toISOString().slice(0, 19).replace('T', ' ');
};

const cursorOf = (row: PublicHouseRow): string =>
  Buffer.from(`${toDbDateTime(row.sortAt)}|${row.id}`).toString('base64url');

const parseCursor = (cursor: string): { cursorAt: string; cursorId: number } => {
  const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
  const separator = decoded.lastIndexOf('|');
  const at = decoded.slice(0, separator);
  const id = Number(decoded.slice(separator + 1));

  if (separator <= 0 || !Number.isInteger(id) || id <= 0 || Number.isNaN(Date.parse(at))) {
    throw appError('VALIDATION_ERROR', {
      message: 'Cursor không hợp lệ.',
      details: [{ path: 'cursor', message: 'Cursor không hợp lệ.' }],
    });
  }

  return { cursorAt: toDbDateTime(at), cursorId: id };
};

type ImageRow = { id: number; mediaId: number; isPrimary: boolean; sortOrder: number };

const imageRows = (rows: ImageRow[]): ImageRow[] =>
  rows.map((row) => ({
    id: row.id,
    mediaId: row.mediaId,
    isPrimary: Boolean(row.isPrimary),
    sortOrder: row.sortOrder,
  }));

const withUrls = async <T extends { mediaId: number }>(
  rows: T[],
): Promise<Array<T & { url: string | null }>> => {
  const urls = await resolveMediaUrls(rows.map((row) => row.mediaId));
  return rows.map((row) => ({ ...row, url: urls.get(row.mediaId) ?? null }));
};

const toHouseCard = async (row: PublicHouseRow) => {
  const primaryImageUrl =
    row.primaryMediaId === null
      ? null
      : ((await resolveMediaUrls([row.primaryMediaId])).get(row.primaryMediaId) ?? null);

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    location: {
      provinceCode: row.provinceCode,
      provinceName: row.provinceName,
      districtCode: row.districtCode,
      districtName: row.districtName,
      wardCode: row.wardCode,
      wardName: row.wardName,
    },
    minPrice: row.minPrice,
    availableRoomCount: Number(row.availableRoomCount),
    primaryImageUrl,
    allowDirectPayment: asBoolean(row.allowDirectPayment),
    allowPlatformPayment: asBoolean(row.allowPlatformPayment),
  };
};

const canUnlockHouse = async (
  house: { id: number; landlordId: number },
  viewerId: number | undefined,
): Promise<boolean> => {
  if (viewerId === undefined) {
    return false;
  }

  if (house.landlordId === viewerId) {
    return true;
  }

  const access = await getAccessSnapshot(viewerId);
  const isPlatformAdmin =
    access.status !== 'locked' &&
    matchingPermissionGrants(access.permissions, PERMISSION_CODES.HOUSE_REVIEW).some(
      (grant) => grant.scopeType === 'platform',
    );

  if (isPlatformAdmin) {
    return true;
  }

  return repository.isHouseUnlockedForViewer(house.id, viewerId);
};

const toRoomSummary = async (
  row: PublicRoomRow,
  primaryImageUrl: string | null,
) => ({
  id: row.id,
  roomNumber: row.roomNumber,
  floor: row.floor,
  priceRoom: row.priceRoom,
  depositAmount: row.depositAmount,
  area: row.area,
  maxPeople: row.maxPeople,
  currentPeople: row.currentPeople,
  status: row.status,
  description: row.description,
  primaryImageUrl,
});

const toHouseDetail = async (
  row: PublicHouseDetailRow,
  rooms: PublicRoomRow[],
  unlocked: boolean,
) => {
  const [houseImages, roomImages, services] = await Promise.all([
    repository.listHouseImages(row.id),
    rooms.length === 0 ? [] : repository.listRoomImagesForRooms(rooms.map((room) => room.id)),
    repository.listHouseServices(row.id),
  ]);

  const images = await withUrls(imageRows(houseImages));
  const roomPrimaryImages = new Map<number, string>();
  const roomUrls = await resolveMediaUrls(roomImages.map((image) => image.mediaId));

  for (const image of roomImages) {
    if (!roomPrimaryImages.has(image.roomId)) {
      const url = roomUrls.get(image.mediaId);
      if (url !== undefined) roomPrimaryImages.set(image.roomId, url);
    }
  }

  const roomSummaries = await Promise.all(
    rooms.map((room) => toRoomSummary(room, roomPrimaryImages.get(room.id) ?? null)),
  );

  return {
    house: {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      rules: row.rules,
      parkingInfo: row.parkingInfo,
      curfewInfo: row.curfewInfo,
      location: {
        provinceCode: row.provinceCode,
        provinceName: row.provinceName,
        districtCode: row.districtCode,
        districtName: row.districtName,
        wardCode: row.wardCode,
        wardName: row.wardName,
        address: unlocked ? row.address : null,
        latitude: unlocked ? row.latitude : null,
        longitude: unlocked ? row.longitude : null,
      },
      landlord: {
        name: row.landlordName,
        phone: unlocked ? row.landlordPhone : null,
      },
      allowDirectPayment: asBoolean(row.allowDirectPayment),
      allowPlatformPayment: asBoolean(row.allowPlatformPayment),
    },
    images,
    rooms: roomSummaries,
    services,
    locked: !unlocked,
  };
};

const requireHouse = async (slug: string): Promise<PublicHouseDetailRow> => {
  const row = await repository.getPublicHouseBySlug(slug);
  if (row === null) throw appError('HOUSE_NOT_FOUND');
  return row;
};

export const searchHouses = async (query: PublicSearchQuery) => {
  const includePartiallyRented = env.public.includePartiallyRented;
  const limit = Math.min(query.limit, env.public.searchMaxLimit);
  const cursor = query.cursor === undefined ? undefined : parseCursor(query.cursor);
  const cacheKey = `search:${JSON.stringify({ ...query, limit, includePartiallyRented })}`;

  return getOrSetPublicCache(cacheKey, async () => {
    const rows = await repository.searchPublicHouses({
      ...cursor,
      limit: limit + 1,
      q: query.q,
      provinceCode: query.provinceCode,
      districtCode: query.districtCode,
      wardCode: query.wardCode,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      minArea: query.minArea,
      maxArea: query.maxArea,
      amenities: query.amenities,
      includePartiallyRented,
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    return {
      items: await Promise.all(page.map(toHouseCard)),
      nextCursor: hasMore && page.length > 0 ? cursorOf(page[page.length - 1]) : null,
    };
  });
};

export const getHouseDetail = async (
  slug: string,
  viewerId: number | undefined,
  ip: string,
  userAgent: string,
) => {
  if (viewerId === undefined) {
    const detail = await getOrSetPublicCache(`house:${slug}:locked`, async () => {
      const row = await requireHouse(slug);
      const rooms = await repository.getPublicRoomsByHouse(row.id, env.public.includePartiallyRented);
      return toHouseDetail(row, rooms, false);
    });
    void recordHouseView(detail.house.id, ip, userAgent);
    return detail;
  }

  const row = await requireHouse(slug);
  const unlocked = await canUnlockHouse(row, viewerId);

  if (!unlocked) {
    const detail = await getOrSetPublicCache(`house:${slug}:locked`, async () => {
      const rooms = await repository.getPublicRoomsByHouse(row.id, env.public.includePartiallyRented);
      return toHouseDetail(row, rooms, false);
    });
    void recordHouseView(row.id, ip, userAgent);
    return detail;
  }

  const rooms = await repository.getPublicRoomsByHouse(row.id, env.public.includePartiallyRented);
  const detail = await toHouseDetail(row, rooms, true);
  void recordHouseView(row.id, ip, userAgent);
  return detail;
};

export const getRoomDetail = async (
  roomId: number,
  viewerId: number | undefined,
) => {
  const build = async () => {
    const room = await repository.getPublicRoomById(roomId, env.public.includePartiallyRented);
    if (room === null) throw appError('ROOM_NOT_FOUND');

    const unlocked = await canUnlockHouse(
      { id: room.houseId, landlordId: room.landlordId },
      viewerId,
    );

    const [images, amenities, services] = await Promise.all([
      repository.listRoomImages(room.id),
      repository.listRoomAmenities(room.id),
      repository.listRoomServices(room.id),
    ]);

    return {
      room: {
        id: room.id,
        roomNumber: room.roomNumber,
        floor: room.floor,
        priceRoom: room.priceRoom,
        depositAmount: room.depositAmount,
        area: room.area,
        maxPeople: room.maxPeople,
        currentPeople: room.currentPeople,
        status: room.status,
        description: room.description,
      },
      house: {
        id: room.houseId,
        slug: room.houseSlug,
        name: room.houseName,
        location: {
          provinceCode: room.provinceCode,
          provinceName: room.provinceName,
          districtCode: room.districtCode,
          districtName: room.districtName,
          wardCode: room.wardCode,
          wardName: room.wardName,
          address: unlocked ? room.address : null,
          latitude: unlocked ? room.latitude : null,
          longitude: unlocked ? room.longitude : null,
        },
        landlord: {
          name: room.landlordName,
          phone: unlocked ? room.landlordPhone : null,
        },
      },
      images: await withUrls(imageRows(images)),
      amenities: amenities.map((amenity) => ({
        id: amenity.id,
        name: amenity.name,
        icon: amenity.icon,
      })),
      services: services.map((service: PublicRoomServiceRow) => ({
        id: service.id,
        name: service.name,
        unit: service.unit,
        price: service.price,
        calcType: service.calcType,
        quantity: service.quantity,
        customPrice: service.customPrice,
      })),
      locked: !unlocked,
    };
  };

  if (viewerId === undefined) {
    return getOrSetPublicCache(`room:${roomId}:locked`, build);
  }

  const room = await repository.getPublicRoomById(roomId, env.public.includePartiallyRented);
  if (room === null) throw appError('ROOM_NOT_FOUND');

  const unlocked = await canUnlockHouse(
    { id: room.houseId, landlordId: room.landlordId },
    viewerId,
  );

  if (!unlocked) {
    return getOrSetPublicCache(`room:${roomId}:locked`, build);
  }

  return build();
};

export const listAmenities = async () =>
  getOrSetPublicCache('amenities', async () => {
    const amenities = await repository.listAmenities();
    return {
      amenities: amenities.map((amenity) => ({
        id: amenity.id,
        name: amenity.name,
        icon: amenity.icon,
      })),
    };
  });

export const getSitemap = async () =>
  getOrSetPublicCache('sitemap', async () => {
    const [houses, rooms] = await Promise.all([
      repository.listSitemapHouses(),
      repository.listSitemapRooms(env.public.includePartiallyRented),
    ]);

    return {
      houses: houses.map((house) => ({
        url: `${env.public.webBaseUrl}/houses/${house.slug}`,
        lastModified: new Date(house.updatedAt).toISOString(),
      })),
      rooms: rooms.map((room) => ({
        url: `${env.public.webBaseUrl}/rooms/${room.id}`,
        lastModified: new Date(room.updatedAt).toISOString(),
      })),
    };
  });
