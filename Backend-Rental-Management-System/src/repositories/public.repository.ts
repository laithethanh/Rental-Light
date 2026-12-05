import { QueryTypes, Op } from 'sequelize';
import { sequelize } from '../config/database';
import { Amenity, Favorite, HouseImage, RoomAmenity, RoomImage } from '../models';
import type {
  AmenityAttributes,
  FavoriteAttributes,
  HouseImageAttributes,
  RoomAmenityAttributes,
  RoomImageAttributes,
} from '../models';

export interface PublicHouseRow {
  id: number;
  slug: string;
  name: string;
  provinceCode: string;
  provinceName: string;
  districtCode: string | null;
  districtName: string | null;
  wardCode: string | null;
  wardName: string | null;
  address: string;
  latitude: string | null;
  longitude: string | null;
  description: string | null;
  rules: string | null;
  parkingInfo: string | null;
  curfewInfo: string | null;
  allowDirectPayment: number | boolean;
  allowPlatformPayment: number | boolean;
  minPrice: string | null;
  availableRoomCount: number;
  primaryMediaId: number | null;
  sortAt: Date | string;
}

export interface PublicHouseDetailRow extends Omit<PublicHouseRow, 'minPrice' | 'availableRoomCount' | 'primaryMediaId' | 'sortAt'> {
  landlordId: number;
  landlordName: string;
  landlordPhone: string;
  reviewedAt: Date | string | null;
  createdAt: Date | string;
}

export interface PublicRoomRow {
  id: number;
  houseId: number;
  roomNumber: string;
  floor: number | null;
  priceRoom: string;
  depositAmount: string;
  area: string | null;
  maxPeople: number;
  currentPeople: number;
  status: string;
  description: string | null;
  houseSlug: string;
  houseName: string;
  provinceCode: string;
  provinceName: string;
  districtCode: string | null;
  districtName: string | null;
  wardCode: string | null;
  wardName: string | null;
  address: string;
  latitude: string | null;
  longitude: string | null;
  landlordId: number;
  landlordName: string;
  landlordPhone: string;
}

export interface PublicHouseSearchInput {
  cursorAt?: string;
  cursorId?: number;
  limit: number;
  q?: string;
  provinceCode?: string;
  districtCode?: string;
  wardCode?: string;
  minPrice?: string;
  maxPrice?: string;
  minArea?: string;
  maxArea?: string;
  amenities?: number[];
  includePartiallyRented: boolean;
}

const roomPublicPredicate = (alias: string, includePartiallyRented: boolean): string => {
  const statuses = includePartiallyRented
    ? "('available','partially_rented')"
    : "('available')";

  return [
    `${alias}.deletedAt IS NULL`,
    `${alias}.isListed = 1`,
    `${alias}.status IN ${statuses}`,
    `${alias}.currentPeople < ${alias}.maxPeople`,
    `NOT EXISTS (SELECT 1 FROM contracts c WHERE c.roomId = ${alias}.id AND c.openKey = 1)`,
    `NOT EXISTS (SELECT 1 FROM deposits d WHERE d.roomId = ${alias}.id AND d.activeKey = 1)`,
  ].join(' AND ');
};

const roomFilters = (alias: string, input: PublicHouseSearchInput): { sql: string; replacements: Record<string, unknown> } => {
  const clauses: string[] = [];
  const replacements: Record<string, unknown> = {};

  if (input.minPrice !== undefined) {
    clauses.push(`${alias}.priceRoom >= :minPrice`);
    replacements.minPrice = input.minPrice;
  }
  if (input.maxPrice !== undefined) {
    clauses.push(`${alias}.priceRoom <= :maxPrice`);
    replacements.maxPrice = input.maxPrice;
  }
  if (input.minArea !== undefined) {
    clauses.push(`${alias}.area >= :minArea`);
    replacements.minArea = input.minArea;
  }
  if (input.maxArea !== undefined) {
    clauses.push(`${alias}.area <= :maxArea`);
    replacements.maxArea = input.maxArea;
  }
  if (input.amenities !== undefined && input.amenities.length > 0) {
    const placeholders = input.amenities.map((amenityId, index) => {
      replacements[`amenity${index}`] = amenityId;
      return `:amenity${index}`;
    });
    clauses.push(
      `(SELECT COUNT(DISTINCT ra.amenityId) FROM room_amenities ra WHERE ra.roomId = ${alias}.id AND ra.amenityId IN (${placeholders.join(', ')})) = ${input.amenities.length}`,
    );
  }

  return { sql: clauses.length > 0 ? ` AND ${clauses.join(' AND ')}` : '', replacements };
};

export const searchPublicHouses = async (
  input: PublicHouseSearchInput,
): Promise<PublicHouseRow[]> => {
  const predicate = roomPublicPredicate('r', input.includePartiallyRented);
  const filters = roomFilters('r', input);
  const replacements: Record<string, unknown> = { ...filters.replacements, limit: input.limit };
  const conditions: string[] = [
    "h.listingStatus = 'published'",
    'h.deletedAt IS NULL',
    "EXISTS (SELECT 1 FROM users u WHERE u.id = h.landlordId AND u.status = 'active' AND u.deletedAt IS NULL)",
    `EXISTS (SELECT 1 FROM rooms r WHERE r.houseId = h.id AND ${predicate}${filters.sql})`,
  ];

  if (input.q !== undefined && input.q !== '') {
    conditions.push("(h.name LIKE :q ESCAPE '!' OR h.address LIKE :q ESCAPE '!')");
    replacements.q = `%${input.q.replace(/[!%_]/g, '!$&')}%`;
  }
  if (input.provinceCode !== undefined) {
    conditions.push('h.provinceCode = :provinceCode');
    replacements.provinceCode = input.provinceCode;
  }
  if (input.districtCode !== undefined) {
    conditions.push('h.districtCode = :districtCode');
    replacements.districtCode = input.districtCode;
  }
  if (input.wardCode !== undefined) {
    conditions.push('h.wardCode = :wardCode');
    replacements.wardCode = input.wardCode;
  }
  if (input.cursorAt !== undefined && input.cursorId !== undefined) {
    conditions.push(
      '(COALESCE(h.reviewedAt, h.createdAt) < :cursorAt OR (COALESCE(h.reviewedAt, h.createdAt) = :cursorAt AND h.id < :cursorId))',
    );
    replacements.cursorAt = input.cursorAt;
    replacements.cursorId = input.cursorId;
  }

  return sequelize.query<PublicHouseRow>(
    `SELECT h.id, h.slug, h.name,
            h.provinceCode, h.provinceName, h.districtCode, h.districtName,
            h.wardCode, h.wardName, h.address, h.latitude, h.longitude,
            h.description, h.rules, h.parkingInfo, h.curfewInfo,
            h.allowDirectPayment, h.allowPlatformPayment,
            (SELECT MIN(r.priceRoom) FROM rooms r WHERE r.houseId = h.id AND ${predicate}${filters.sql}) AS minPrice,
            (SELECT COUNT(*) FROM rooms r WHERE r.houseId = h.id AND ${predicate}${filters.sql}) AS availableRoomCount,
            (SELECT hi.mediaId FROM house_images hi WHERE hi.houseId = h.id
              ORDER BY hi.isPrimary DESC, hi.sortOrder ASC, hi.id ASC LIMIT 1) AS primaryMediaId,
            COALESCE(h.reviewedAt, h.createdAt) AS sortAt
       FROM houses h
      WHERE ${conditions.join(' AND ')}
      ORDER BY COALESCE(h.reviewedAt, h.createdAt) DESC, h.id DESC
      LIMIT :limit`,
    { replacements, type: QueryTypes.SELECT },
  );
};

export const getPublicHouseBySlug = async (
  slug: string,
): Promise<PublicHouseDetailRow | null> => {
  const rows = await sequelize.query<PublicHouseDetailRow>(
    `SELECT h.id, h.slug, h.name,
            h.provinceCode, h.provinceName, h.districtCode, h.districtName,
            h.wardCode, h.wardName, h.address, h.latitude, h.longitude,
            h.description, h.rules, h.parkingInfo, h.curfewInfo,
            h.allowDirectPayment, h.allowPlatformPayment,
            h.reviewedAt, h.createdAt,
            h.landlordId,
            u.fullName AS landlordName, u.phone AS landlordPhone
       FROM houses h
       JOIN users u ON u.id = h.landlordId
      WHERE h.slug = :slug AND h.listingStatus = 'published' AND h.deletedAt IS NULL
        AND u.status = 'active' AND u.deletedAt IS NULL
      LIMIT 1`,
    { replacements: { slug }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};

export const getPublicRoomsByHouse = async (
  houseId: number,
  includePartiallyRented: boolean,
): Promise<PublicRoomRow[]> =>
  sequelize.query<PublicRoomRow>(
    `SELECT r.id, r.houseId, r.roomNumber, r.floor, r.priceRoom, r.depositAmount, r.area,
            r.maxPeople, r.currentPeople, r.status, r.description,
            h.slug AS houseSlug, h.name AS houseName,
            h.provinceCode, h.provinceName, h.districtCode, h.districtName,
            h.wardCode, h.wardName, h.address, h.latitude, h.longitude,
            h.landlordId, u.fullName AS landlordName, u.phone AS landlordPhone
       FROM rooms r
       JOIN houses h ON h.id = r.houseId
       JOIN users u ON u.id = h.landlordId
      WHERE r.houseId = :houseId AND h.listingStatus = 'published' AND h.deletedAt IS NULL
        AND u.status = 'active' AND u.deletedAt IS NULL
        AND ${roomPublicPredicate('r', includePartiallyRented)}
      ORDER BY r.priceRoom ASC, r.id ASC`,
    { replacements: { houseId }, type: QueryTypes.SELECT },
  );

export const getPublicRoomById = async (
  roomId: number,
  includePartiallyRented: boolean,
): Promise<PublicRoomRow | null> => {
  const rows = await sequelize.query<PublicRoomRow>(
    `SELECT r.id, r.houseId, r.roomNumber, r.floor, r.priceRoom, r.depositAmount, r.area,
            r.maxPeople, r.currentPeople, r.status, r.description,
            h.slug AS houseSlug, h.name AS houseName,
            h.provinceCode, h.provinceName, h.districtCode, h.districtName,
            h.wardCode, h.wardName, h.address, h.latitude, h.longitude,
            h.landlordId, u.fullName AS landlordName, u.phone AS landlordPhone
       FROM rooms r
       JOIN houses h ON h.id = r.houseId
       JOIN users u ON u.id = h.landlordId
      WHERE r.id = :roomId AND h.listingStatus = 'published' AND h.deletedAt IS NULL
        AND u.status = 'active' AND u.deletedAt IS NULL
        AND ${roomPublicPredicate('r', includePartiallyRented)}
      LIMIT 1`,
    { replacements: { roomId }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};

export const listHouseImages = async (houseId: number): Promise<HouseImageAttributes[]> =>
  (await HouseImage.findAll({
    where: { houseId },
    order: [['isPrimary', 'DESC'], ['sortOrder', 'ASC'], ['id', 'ASC']],
  })) as unknown as HouseImageAttributes[];

export const listRoomImages = async (roomId: number): Promise<RoomImageAttributes[]> =>
  (await RoomImage.findAll({
    where: { roomId },
    order: [['isPrimary', 'DESC'], ['sortOrder', 'ASC'], ['id', 'ASC']],
  })) as unknown as RoomImageAttributes[];

export const listRoomImagesForRooms = async (roomIds: number[]): Promise<RoomImageAttributes[]> =>
  (await RoomImage.findAll({
    where: { roomId: { [Op.in]: roomIds } },
    order: [['isPrimary', 'DESC'], ['sortOrder', 'ASC'], ['id', 'ASC']],
  })) as unknown as RoomImageAttributes[];

export const listRoomAmenities = async (roomId: number): Promise<AmenityAttributes[]> => {
  const assignments = (await RoomAmenity.findAll({
    where: { roomId },
  })) as unknown as RoomAmenityAttributes[];
  const amenityIds = assignments.map((assignment) => assignment.amenityId);
  if (amenityIds.length === 0) return [];
  return (await Amenity.findAll({
    where: { id: amenityIds },
    order: [['name', 'ASC'], ['id', 'ASC']],
  })) as unknown as AmenityAttributes[];
};

export const listAmenities = async (): Promise<AmenityAttributes[]> =>
  (await Amenity.findAll({
    attributes: ['id', 'name', 'icon'],
    order: [['name', 'ASC'], ['id', 'ASC']],
  })) as unknown as AmenityAttributes[];

export interface PublicRoomServiceRow {
  id: number;
  name: string;
  unit: string;
  price: string;
  calcType: string;
  quantity: string;
  customPrice: string | null;
}

export const listRoomServices = async (roomId: number): Promise<PublicRoomServiceRow[]> =>
  sequelize.query<PublicRoomServiceRow>(
    `SELECT s.id, s.name, s.unit, s.price, s.calcType, rs.quantity, rs.customPrice
       FROM room_services rs
       JOIN services s ON s.id = rs.serviceId
      WHERE rs.roomId = :roomId AND s.isActive = 1
      ORDER BY s.name ASC, s.id ASC`,
    { replacements: { roomId }, type: QueryTypes.SELECT },
  );

export const listHouseServices = async (houseId: number) =>
  sequelize.query<PublicRoomServiceRow>(
    `SELECT s.id, s.name, s.unit, s.price, s.calcType, 1 AS quantity, NULL AS customPrice
       FROM services s
      WHERE s.houseId = :houseId AND s.isActive = 1
      ORDER BY s.name ASC, s.id ASC`,
    { replacements: { houseId }, type: QueryTypes.SELECT },
  );

export const isHouseUnlockedForViewer = async (houseId: number, userId: number): Promise<boolean> => {
  const rows = await sequelize.query<{ unlocked: number }>(
    `SELECT 1 AS unlocked
       FROM rooms r
      WHERE r.houseId = :houseId AND (
        EXISTS (SELECT 1 FROM rental_requests rr
                 WHERE rr.roomId = r.id AND rr.userId = :userId
                   AND rr.status IN ('confirmed','viewed','completed'))
        OR EXISTS (SELECT 1 FROM contracts c
                    WHERE c.roomId = r.id AND c.tenantId = :userId
                      AND c.status IN ('active','finished'))
      )
      LIMIT 1`,
    { replacements: { houseId, userId }, type: QueryTypes.SELECT },
  );

  return rows.length > 0;
};

export const getFavoriteRoomIds = async (userId: number, roomIds: number[]): Promise<Set<number>> => {
  if (roomIds.length === 0) return new Set();
  const rows = (await Favorite.findAll({
    where: { userId, roomId: roomIds },
  })) as unknown as FavoriteAttributes[];
  return new Set(rows.map((row) => row.roomId));
};

export const addFavorite = async (userId: number, roomId: number) =>
  Favorite.findOrCreate({ where: { userId, roomId }, defaults: { userId, roomId } });

export const removeFavorite = async (userId: number, roomId: number): Promise<number> =>
  Favorite.destroy({ where: { userId, roomId } });

export const listFavoriteRooms = async (
  userId: number,
  includePartiallyRented: boolean,
): Promise<PublicRoomRow[]> =>
  sequelize.query<PublicRoomRow>(
    `SELECT r.id, r.houseId, r.roomNumber, r.floor, r.priceRoom, r.depositAmount, r.area,
            r.maxPeople, r.currentPeople, r.status, r.description,
            h.slug AS houseSlug, h.name AS houseName,
            h.provinceCode, h.provinceName, h.districtCode, h.districtName,
            h.wardCode, h.wardName, h.address, h.latitude, h.longitude,
            h.landlordId, u.fullName AS landlordName, u.phone AS landlordPhone
       FROM favorites f
       JOIN rooms r ON r.id = f.roomId
       JOIN houses h ON h.id = r.houseId
       JOIN users u ON u.id = h.landlordId
      WHERE f.userId = :userId AND h.listingStatus = 'published' AND h.deletedAt IS NULL
        AND u.status = 'active' AND u.deletedAt IS NULL
        AND ${roomPublicPredicate('r', includePartiallyRented)}
      ORDER BY f.createdAt DESC, r.id DESC`,
    { replacements: { userId }, type: QueryTypes.SELECT },
  );

export const listSitemapHouses = async () =>
  sequelize.query<{ slug: string; updatedAt: Date | string }>(
    `SELECT h.slug, h.updatedAt
       FROM houses h
       JOIN users u ON u.id = h.landlordId
      WHERE h.listingStatus = 'published' AND h.deletedAt IS NULL
        AND u.status = 'active' AND u.deletedAt IS NULL
      ORDER BY h.updatedAt DESC`,
    { type: QueryTypes.SELECT },
  );

export const listSitemapRooms = async (includePartiallyRented: boolean) =>
  sequelize.query<{ id: number; updatedAt: Date | string }>(
    `SELECT r.id, r.updatedAt
       FROM rooms r
       JOIN houses h ON h.id = r.houseId
       JOIN users u ON u.id = h.landlordId
      WHERE h.listingStatus = 'published' AND h.deletedAt IS NULL
        AND u.status = 'active' AND u.deletedAt IS NULL
        AND ${roomPublicPredicate('r', includePartiallyRented)}
      ORDER BY r.updatedAt DESC`,
    { type: QueryTypes.SELECT },
  );
