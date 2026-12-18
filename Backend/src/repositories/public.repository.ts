import { QueryTypes } from 'sequelize';
import { sequelize } from '../config/database';
import { Amenity } from '../models';
import type { AmenityAttributes } from '../models';

export const roomPublicPredicate = (alias: string, includePartiallyRented: boolean): string => {
  const base = [
    `${alias}.deletedAt IS NULL`,
    `${alias}.isListed = 1`,
    `${alias}.currentPeople < ${alias}.maxPeople`,
    `NOT EXISTS (SELECT 1 FROM deposits d WHERE d.roomId = ${alias}.id AND d.activeKey = 1)`,
  ];

  const noOpenContract =
    `NOT EXISTS (SELECT 1 FROM contracts c WHERE c.roomId = ${alias}.id AND c.openKey = 1)`;
  const hasActiveContract =
    `EXISTS (SELECT 1 FROM contracts c WHERE c.roomId = ${alias}.id AND c.status = 'active')`;

  if (!includePartiallyRented) {
    return [
      ...base,
      `${alias}.status = 'available'`,
      noOpenContract,
    ].join(' AND ');
  }

  const bookableState = [
    `(${alias}.status = 'available' AND ${noOpenContract})`,
    'OR',
    `(${alias}.status = 'partially_rented' AND ${hasActiveContract})`,
  ].join(' ');

  return [...base, `(${bookableState})`].join(' AND ');
};

/**
 * A room is only reachable/rentable by tenants while it has an active paid listing.
 * Ignored for the free "app usage" subscription: only the listing fee gates visibility.
 */
export const roomHasActivePaidListing = (alias: string): string =>
  `EXISTS (
     SELECT 1 FROM listings l
      WHERE l.roomId = ${alias}.id AND l.deletedAt IS NULL
        AND l.status = 'published'
        AND l.packageId IS NOT NULL
        AND l.expiresAt IS NOT NULL AND l.expiresAt > NOW()
        AND EXISTS (
          SELECT 1 FROM listing_orders lo
           WHERE lo.listingId = l.id AND lo.status = 'success'
        )
   )`;

/** Room publicly visible = bookable/available AND covered by an active paid listing. */
export const roomPublicVisiblePredicate = (
  alias: string,
  includePartiallyRented: boolean,
): string =>
  `${roomPublicPredicate(alias, includePartiallyRented)} AND ${roomHasActivePaidListing(alias)}`;

/** Runtime check for a single room, used to block booking/deposit without an active paid listing. */
export const hasActivePaidListingForRoom = async (roomId: number): Promise<boolean> => {
  const rows = await sequelize.query<{ ok: number }>(
    `SELECT 1 AS ok
       FROM listings l
      WHERE l.roomId = :roomId AND l.deletedAt IS NULL
        AND l.status = 'published'
        AND l.packageId IS NOT NULL
        AND l.expiresAt IS NOT NULL AND l.expiresAt > NOW()
        AND EXISTS (
          SELECT 1 FROM listing_orders lo
           WHERE lo.listingId = l.id AND lo.status = 'success'
        )
      LIMIT 1`,
    { replacements: { roomId }, type: QueryTypes.SELECT },
  );

  return rows.length > 0;
};

export const listAmenities = async (): Promise<AmenityAttributes[]> =>
  (await Amenity.findAll({
    attributes: ['id', 'name', 'icon'],
    order: [['name', 'ASC'], ['id', 'ASC']],
  })) as unknown as AmenityAttributes[];

export const listSitemapListings = async (includePartiallyRented: boolean) =>
  sequelize.query<{ slug: string; updatedAt: Date | string }>(
    `SELECT l.slug, l.updatedAt
       FROM listings l
       LEFT JOIN rooms r ON r.id = l.roomId
      WHERE l.deletedAt IS NULL AND l.status = 'published'
        AND (l.expiresAt IS NULL OR l.expiresAt > NOW())
        AND EXISTS (
          SELECT 1 FROM users u
           WHERE u.id = l.userId AND u.status = 'active' AND u.deletedAt IS NULL
        )
        AND (
          (l.houseId IS NULL AND l.roomId IS NULL)
          OR EXISTS (
            SELECT 1 FROM houses h
             WHERE h.id = COALESCE(r.houseId, l.houseId)
               AND h.listingStatus = 'published' AND h.deletedAt IS NULL
          )
        )
        AND (l.roomId IS NULL OR ${roomPublicPredicate('r', includePartiallyRented)})
      ORDER BY l.updatedAt DESC`,
    { type: QueryTypes.SELECT },
  );
