import { QueryTypes } from 'sequelize';
import { sequelize, type RentalRequestStatus } from '../models';

export interface RentalRequestCursor {
  createdAt: Date;
  id: number;
}

export interface RentalRequestListFilter {
  cursor?: RentalRequestCursor;
  status?: RentalRequestStatus;
  appointmentFrom?: Date;
  appointmentTo?: Date;
  limit: number;
}

export interface RentalRequestTenantRow {
  id: number;
  roomId: number;
  appointmentDate: Date;
  quantityPeople: number;
  expectedMoveInDate: string | null;
  note: string | null;
  status: RentalRequestStatus;
  rejectReason: string | null;
  handledBy: number | null;
  handledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  roomNumber: string;
  priceRoom: string;
  roomStatus: import('../models').RoomStatus;
  depositAmount: string;
  houseId: number;
  houseName: string;
  houseSlug: string;
  houseAddress: string;
  allowDirectPayment: boolean | number;
}

export interface RentalRequestHouseRow {
  id: number;
  roomId: number;
  appointmentDate: Date;
  quantityPeople: number;
  expectedMoveInDate: string | null;
  note: string | null;
  status: RentalRequestStatus;
  rejectReason: string | null;
  handledBy: number | null;
  handledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  roomNumber: string;
  priceRoom: string;
  roomStatus: import('../models').RoomStatus;
  depositAmount: string;
  houseId: number;
  houseName: string;
  houseSlug: string;
  houseAddress: string;
  allowDirectPayment: boolean | number;
  tenantId: number;
  tenantName: string | null;
  tenantPhone: string | null;
}

const toDbDateTime = (value: Date): string =>
  value.toISOString().slice(0, 19).replace('T', ' ');

const whereClause = (filter: RentalRequestListFilter): string => {
  const conditions: string[] = [];

  if (filter.status !== undefined) conditions.push('rr.status = :status');
  if (filter.appointmentFrom !== undefined) {
    conditions.push('rr.appointmentDate >= :appointmentFrom');
  }
  if (filter.appointmentTo !== undefined) {
    conditions.push('rr.appointmentDate < :appointmentTo');
  }
  if (filter.cursor !== undefined) {
    conditions.push(
      '(rr.createdAt < :cursorAt OR (rr.createdAt = :cursorAt AND rr.id < :cursorId))',
    );
  }

  return conditions.length === 0 ? '' : `AND ${conditions.join(' AND ')}`;
};

const listReplacements = (
  filter: RentalRequestListFilter,
  extra: Record<string, number>,
): Record<string, string | number> => {
  const replacements: Record<string, string | number> = {
    ...extra,
    limit: filter.limit,
  };

  if (filter.status !== undefined) replacements.status = filter.status;
  if (filter.appointmentFrom !== undefined) {
    replacements.appointmentFrom = toDbDateTime(filter.appointmentFrom);
  }
  if (filter.appointmentTo !== undefined) {
    replacements.appointmentTo = toDbDateTime(filter.appointmentTo);
  }
  if (filter.cursor !== undefined) {
    replacements.cursorAt = toDbDateTime(filter.cursor.createdAt);
    replacements.cursorId = filter.cursor.id;
  }

  return replacements;
};

const baseSelect = `
  SELECT rr.id, rr.roomId, rr.appointmentDate, rr.quantityPeople,
         rr.expectedMoveInDate, rr.note, rr.status, rr.rejectReason,
         rr.handledBy, rr.handledAt, rr.createdAt, rr.updatedAt,
         r.roomNumber, r.priceRoom, r.status AS roomStatus, r.depositAmount, r.houseId,
         h.name AS houseName, h.slug AS houseSlug, h.address AS houseAddress,
         h.allowDirectPayment
    FROM rental_requests rr
    JOIN rooms r ON r.id = rr.roomId AND r.deletedAt IS NULL
    JOIN houses h ON h.id = r.houseId AND h.deletedAt IS NULL
`;

export const listRentalRequestsForTenant = async (
  userId: number,
  filter: RentalRequestListFilter,
): Promise<RentalRequestTenantRow[]> =>
  sequelize.query<RentalRequestTenantRow>(
    `${baseSelect}
      WHERE rr.userId = :userId
      ${whereClause(filter)}
      ORDER BY rr.createdAt DESC, rr.id DESC
      LIMIT :limit`,
    {
      replacements: listReplacements(filter, { userId }),
      type: QueryTypes.SELECT,
    },
  );

export const listRentalRequestsForHouse = async (
  houseId: number,
  filter: RentalRequestListFilter,
): Promise<RentalRequestHouseRow[]> =>
  sequelize.query<RentalRequestHouseRow>(
    `SELECT rr.id, rr.roomId, rr.appointmentDate, rr.quantityPeople,
            rr.expectedMoveInDate, rr.note, rr.status, rr.rejectReason,
            rr.handledBy, rr.handledAt, rr.createdAt, rr.updatedAt,
            r.roomNumber, r.priceRoom, r.status AS roomStatus, r.depositAmount, r.houseId,
            h.name AS houseName, h.slug AS houseSlug, h.address AS houseAddress,
            h.allowDirectPayment,
            rr.userId AS tenantId, u.fullName AS tenantName,
            CASE
              WHEN rr.status IN ('confirmed', 'viewed', 'no_show', 'completed')
              THEN u.phone
              ELSE NULL
            END AS tenantPhone
       FROM rental_requests rr
       JOIN rooms r ON r.id = rr.roomId AND r.deletedAt IS NULL
       JOIN houses h ON h.id = r.houseId AND h.deletedAt IS NULL
       LEFT JOIN users u ON u.id = rr.userId AND u.deletedAt IS NULL
      WHERE r.houseId = :houseId
      ${whereClause(filter)}
      ORDER BY rr.createdAt DESC, rr.id DESC
      LIMIT :limit`,
    {
      replacements: listReplacements(filter, { houseId }),
      type: QueryTypes.SELECT,
    },
  );

export const countRentalRequestsForHouse = async (
  houseId: number,
  filter: Pick<RentalRequestListFilter, 'appointmentFrom' | 'appointmentTo'>,
): Promise<Array<{ status: RentalRequestStatus; count: number }>> => {
  const conditions: string[] = ['r.houseId = :houseId'];
  const replacements: Record<string, string | number> = { houseId };

  if (filter.appointmentFrom !== undefined) {
    conditions.push('rr.appointmentDate >= :appointmentFrom');
    replacements.appointmentFrom = toDbDateTime(filter.appointmentFrom);
  }
  if (filter.appointmentTo !== undefined) {
    conditions.push('rr.appointmentDate < :appointmentTo');
    replacements.appointmentTo = toDbDateTime(filter.appointmentTo);
  }

  return sequelize.query<{ status: RentalRequestStatus; count: number }>(
    `SELECT rr.status AS status, COUNT(*) AS count
       FROM rental_requests rr
       JOIN rooms r ON r.id = rr.roomId AND r.deletedAt IS NULL
       JOIN houses h ON h.id = r.houseId AND h.deletedAt IS NULL
      WHERE ${conditions.join(' AND ')}
      GROUP BY rr.status`,
    { replacements, type: QueryTypes.SELECT },
  );
};
