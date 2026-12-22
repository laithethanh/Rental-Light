import { QueryTypes } from 'sequelize';
import { sequelize } from '../models';
import type { BillStatus, MeterReadingType, ServiceCalcType } from '../models';

export interface BillListFilter {
  status?: BillStatus;
  contractId?: number;
  month?: number;
  year?: number;
  houseId?: number;
  limit: number;
  offset: number;
}

export interface BillRow {
  id: number;
  billCode: string;
  contractId: number;
  contractCode: string;
  landlordId: number;
  billType: string;
  month: number;
  year: number;
  periodStart: string;
  periodEnd: string;
  roomAmount: string;
  serviceAmount: string;
  otherAmount: string;
  discountAmount: string;
  lateFee: string;
  totalAmount: string;
  paidAmount: string;
  status: BillStatus;
  sequenceNumber: number;
  dueDate: string;
  issuedAt: Date | null;
  paidAt: Date | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
  roomId: number;
  roomNumber: string;
  houseId: number;
  houseName: string;
  houseSlug: string;
  houseAddress: string;
  allowDirectPayment: boolean;
  tenantId: number;
  tenantFullName: string;
  tenantPhone: string | null;
}

export interface BillDetailRow {
  id: number;
  billId: number;
  itemType: string;
  serviceId: number | null;
  serviceName: string | null;
  description: string;
  oldValue: string | null;
  newValue: string | null;
  quantity: string;
  unit: string | null;
  unitPrice: string;
  subTotal: string;
}

export interface BillUsageRow {
  id: number;
  roomId: number;
  serviceId: number;
  serviceName: string;
  unit: string;
  readingType: MeterReadingType;
  month: number;
  year: number;
  oldValue: string;
  newValue: string;
  isMeterReset: boolean;
  usageValue: string;
  imageProofMediaId: number | null;
}

export interface MeterReadingRow {
  id: number;
  roomId: number;
  roomNumber: string;
  serviceId: number;
  serviceName: string;
  unit: string;
  calcType: ServiceCalcType;
  readingType: MeterReadingType;
  month: number;
  year: number;
  oldValue: string;
  newValue: string;
  isMeterReset: boolean;
  usageValue: string;
  imageProofMediaId: number | null;
  billId: number | null;
  recordedBy: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ContractBillingRow {
  contractId: number;
  roomId: number;
  landlordId: number;
  tenantId: number;
  startDate: string;
  endDate: string | null;
  terminatedAt: Date | string | null;
  monthlyRent: string;
  paymentCycle: number;
  paymentDueDay: number;
  roomNumber: string;
  houseId: number;
  houseName: string;
}

export interface RoomServiceBillingRow {
  serviceId: number;
  quantity: string;
  customPrice: string | null;
  name: string;
  unit: string;
  calcType: ServiceCalcType;
  price: string;
}

const billSelect = `
  SELECT b.id, b.billCode, b.contractId, c.contractCode, b.landlordId, b.billType,
         b.month, b.year, b.periodStart, b.periodEnd, b.roomAmount, b.serviceAmount,
         b.otherAmount, b.discountAmount, b.lateFee, b.totalAmount, b.paidAmount,
         b.status, b.sequenceNumber, b.dueDate, b.issuedAt, b.paidAt, b.note,
         b.createdAt, b.updatedAt,
         r.id AS roomId, r.roomNumber, r.houseId, h.name AS houseName,
         h.slug AS houseSlug, h.address AS houseAddress,
         h.allowDirectPayment,
         u.id AS tenantId, u.fullName AS tenantFullName, u.phone AS tenantPhone
    FROM bills b
    JOIN contracts c ON c.id = b.contractId
    JOIN rooms r ON r.id = c.roomId
    JOIN houses h ON h.id = r.houseId
    JOIN users u ON u.id = c.tenantId
`;

const billFilterSql = (filter: BillListFilter): string => {
  const conditions: string[] = [];

  if (filter.status !== undefined) conditions.push('b.status = :status');
  if (filter.contractId !== undefined) conditions.push('b.contractId = :contractId');
  if (filter.month !== undefined) conditions.push('b.month = :month');
  if (filter.year !== undefined) conditions.push('b.year = :year');
  if (filter.houseId !== undefined) conditions.push('r.houseId = :houseId');

  return conditions.length === 0 ? '' : `AND ${conditions.join(' AND ')}`;
};

const billFilterReplacements = (
  filter: BillListFilter,
  extra: Record<string, number>,
): Record<string, string | number> => {
  const replacements: Record<string, string | number> = { ...extra };

  if (filter.status !== undefined) replacements.status = filter.status;
  if (filter.contractId !== undefined) replacements.contractId = filter.contractId;
  if (filter.month !== undefined) replacements.month = filter.month;
  if (filter.year !== undefined) replacements.year = filter.year;
  if (filter.houseId !== undefined) replacements.houseId = filter.houseId;

  return replacements;
};

export const listBillsForHouse = async (
  houseId: number,
  filter: BillListFilter,
): Promise<{ rows: BillRow[]; total: number }> => {
  const whereSql = `WHERE r.houseId = :houseId ${billFilterSql(filter)}`;
  const replacements = billFilterReplacements(filter, { houseId });

  const rows = await sequelize.query<BillRow>(
    `${billSelect}
      ${whereSql}
      ORDER BY b.dueDate DESC, b.id DESC
      LIMIT :limit OFFSET :offset`,
    {
      replacements: { ...replacements, limit: filter.limit, offset: filter.offset },
      type: QueryTypes.SELECT,
    },
  );

  const [count] = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(*) AS total
       FROM bills b
       JOIN contracts c ON c.id = b.contractId
       JOIN rooms r ON r.id = c.roomId
      ${whereSql}`,
    { replacements, type: QueryTypes.SELECT },
  );

  return { rows, total: Number(count?.total ?? 0) };
};

export const listBillsForAdmin = async (
  filter: BillListFilter,
): Promise<{ rows: BillRow[]; total: number }> => {
  const whereSql = `WHERE 1 = 1 ${billFilterSql(filter)}`;
  const replacements = billFilterReplacements(filter, {});

  const rows = await sequelize.query<BillRow>(
    `${billSelect}
      ${whereSql}
      ORDER BY b.dueDate DESC, b.id DESC
      LIMIT :limit OFFSET :offset`,
    {
      replacements: { ...replacements, limit: filter.limit, offset: filter.offset },
      type: QueryTypes.SELECT,
    },
  );

  const [count] = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(*) AS total
       FROM bills b
       JOIN contracts c ON c.id = b.contractId
       JOIN rooms r ON r.id = c.roomId
      ${whereSql}`,
    { replacements, type: QueryTypes.SELECT },
  );

  return { rows, total: Number(count?.total ?? 0) };
};

export const listBillsForTenant = async (
  userId: number,
  filter: BillListFilter,
): Promise<{ rows: BillRow[]; total: number }> => {
  const tenantFilter = `
    b.status <> 'draft'
    AND (c.tenantId = :userId OR EXISTS (
      SELECT 1 FROM contract_occupants co
       WHERE co.contractId = c.id AND co.userId = :userId
         AND (co.moveInDate IS NULL OR co.moveInDate <= b.periodEnd)
         AND (co.moveOutDate IS NULL OR co.moveOutDate >= b.periodStart)
    ))
  `;
  const whereSql = `WHERE ${tenantFilter} ${billFilterSql(filter)}`;
  const replacements = billFilterReplacements(filter, { userId });

  const rows = await sequelize.query<BillRow>(
    `${billSelect}
      ${whereSql}
      ORDER BY b.dueDate DESC, b.id DESC
      LIMIT :limit OFFSET :offset`,
    {
      replacements: { ...replacements, limit: filter.limit, offset: filter.offset },
      type: QueryTypes.SELECT,
    },
  );

  const [count] = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(*) AS total
       FROM bills b
       JOIN contracts c ON c.id = b.contractId
      ${whereSql}`,
    { replacements, type: QueryTypes.SELECT },
  );

  return { rows, total: Number(count?.total ?? 0) };
};

export const findBillRow = async (billId: number): Promise<BillRow | null> => {
  const rows = await sequelize.query<BillRow>(
    `${billSelect} WHERE b.id = :billId LIMIT 1`,
    { replacements: { billId }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};

export interface BillPaymentAccountRow {
  houseId: number;
  defaultBankAccountId: number | null;
  allowDirectPayment: boolean;
}

export const findBillPaymentAccount = async (
  billId: number,
): Promise<BillPaymentAccountRow | null> => {
  const rows = await sequelize.query<BillPaymentAccountRow>(
    `SELECT r.houseId, h.defaultBankAccountId, h.allowDirectPayment
       FROM bills b
       JOIN contracts c ON c.id = b.contractId
       JOIN rooms r ON r.id = c.roomId
       JOIN houses h ON h.id = r.houseId
      WHERE b.id = :billId
      LIMIT 1`,
    { replacements: { billId }, type: QueryTypes.SELECT },
  );

  const row = rows[0];

  return row === undefined
    ? null
    : {
        houseId: row.houseId,
        defaultBankAccountId:
          row.defaultBankAccountId === null ? null : Number(row.defaultBankAccountId),
        allowDirectPayment: Boolean(row.allowDirectPayment),
      };
};

export const listBillDetails = async (billId: number): Promise<BillDetailRow[]> =>
  sequelize.query<BillDetailRow>(
    `SELECT bd.id, bd.billId, bd.itemType, bd.serviceId, s.name AS serviceName,
            bd.description, bd.oldValue, bd.newValue, bd.quantity, bd.unit,
            bd.unitPrice, bd.subTotal
       FROM bill_details bd
       LEFT JOIN services s ON s.id = bd.serviceId
      WHERE bd.billId = :billId
      ORDER BY bd.id ASC`,
    { replacements: { billId }, type: QueryTypes.SELECT },
  );

export const listBillUsage = async (billId: number): Promise<BillUsageRow[]> =>
  sequelize.query<BillUsageRow>(
    `SELECT u.id, u.roomId, u.serviceId, s.name AS serviceName, s.unit,
            u.readingType, u.month, u.year, u.oldValue, u.newValue,
            u.isMeterReset, u.usageValue, u.imageProofMediaId
       FROM electric_water_usage u
       JOIN services s ON s.id = u.serviceId
      WHERE u.billId = :billId
      ORDER BY u.id ASC`,
    { replacements: { billId }, type: QueryTypes.SELECT },
  );

export const listMeterReadings = async (
  houseId: number,
  filter: { year?: number; month?: number; roomId?: number; readingType?: MeterReadingType },
): Promise<MeterReadingRow[]> => {
  const conditions = ['r.houseId = :houseId'];
  const replacements: Record<string, number | string> = { houseId };

  if (filter.year !== undefined) {
    conditions.push('u.year = :year');
    replacements.year = filter.year;
  }

  if (filter.month !== undefined) {
    conditions.push('u.month = :month');
    replacements.month = filter.month;
  }

  if (filter.roomId !== undefined) {
    conditions.push('u.roomId = :roomId');
    replacements.roomId = filter.roomId;
  }

  if (filter.readingType !== undefined) {
    conditions.push('u.readingType = :readingType');
    replacements.readingType = filter.readingType;
  }

  return sequelize.query<MeterReadingRow>(
    `SELECT u.id, u.roomId, r.roomNumber, u.serviceId, s.name AS serviceName,
            s.unit, s.calcType, u.readingType, u.month, u.year, u.oldValue,
            u.newValue, u.isMeterReset, u.usageValue, u.imageProofMediaId,
            u.billId, u.recordedBy, u.createdAt, u.updatedAt
       FROM electric_water_usage u
       JOIN rooms r ON r.id = u.roomId
       JOIN services s ON s.id = u.serviceId
      WHERE ${conditions.join(' AND ')}
      ORDER BY r.roomNumber ASC, s.name ASC`,
    { replacements, type: QueryTypes.SELECT },
  );
};

export const listContractsForBilling = async (
  houseId: number,
  periodStart: string,
  periodEnd: string,
  contractIds?: number[],
): Promise<ContractBillingRow[]> => {
  const conditions = [
    "c.status IN ('active', 'finished', 'liquidated', 'terminated')",
    'c.startDate <= :periodEnd',
    '(COALESCE(c.terminatedAt, c.endDate) IS NULL OR COALESCE(c.terminatedAt, c.endDate) >= :periodStart)',
  ];
  const replacements: Record<string, string | number | number[]> = {
    houseId,
    periodStart,
    periodEnd,
  };

  if (contractIds !== undefined && contractIds.length > 0) {
    conditions.push('c.id IN (:contractIds)');
    replacements.contractIds = contractIds;
  }

  return sequelize.query<ContractBillingRow>(
    `SELECT c.id AS contractId, c.roomId, c.landlordId, c.tenantId, c.startDate,
            c.endDate, c.terminatedAt, c.monthlyRent, c.paymentCycle, c.paymentDueDay, r.roomNumber,
            r.houseId, h.name AS houseName
       FROM contracts c
       JOIN rooms r ON r.id = c.roomId
       JOIN houses h ON h.id = r.houseId
      WHERE r.houseId = :houseId AND ${conditions.join(' AND ')}
      ORDER BY c.id ASC`,
    { replacements, type: QueryTypes.SELECT },
  );
};

export const listRoomServicesForBilling = async (
  roomId: number,
): Promise<RoomServiceBillingRow[]> =>
  sequelize.query<RoomServiceBillingRow>(
    `SELECT rs.serviceId, rs.quantity, rs.customPrice, s.name, s.unit,
            s.calcType, s.price
       FROM room_services rs
       JOIN services s ON s.id = rs.serviceId
      WHERE rs.roomId = :roomId AND s.isActive = TRUE
      ORDER BY rs.serviceId ASC`,
    { replacements: { roomId }, type: QueryTypes.SELECT },
  );

export const findEffectiveServicePrice = async (
  serviceId: number,
  onDate: string,
  fallbackPrice: string,
): Promise<string> => {
  const rows = await sequelize.query<{ price: string }>(
    `SELECT price
       FROM service_price_history
      WHERE serviceId = :serviceId AND effectiveFrom <= :onDate
      ORDER BY effectiveFrom DESC, id DESC
      LIMIT 1`,
    { replacements: { serviceId, onDate }, type: QueryTypes.SELECT },
  );

  return rows[0]?.price ?? fallbackPrice;
};

export const countActiveOccupants = async (
  contractId: number,
  asOf: string,
): Promise<number> => {
  const [row] = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(*) AS total
       FROM contract_occupants
      WHERE contractId = :contractId
        AND (moveInDate IS NULL OR moveInDate <= :asOf)
        AND (moveOutDate IS NULL OR moveOutDate >= :asOf)`,
    { replacements: { contractId, asOf }, type: QueryTypes.SELECT },
  );

  return Number(row?.total ?? 0);
};

export const maxBillSequence = async (
  contractId: number,
  billType: string,
  periodStart: string,
): Promise<number> => {
  const [row] = await sequelize.query<{ maxSequence: number | string | null }>(
    `SELECT MAX(sequenceNumber) AS maxSequence
       FROM bills
      WHERE contractId = :contractId AND billType = :billType AND periodStart = :periodStart`,
    { replacements: { contractId, billType, periodStart }, type: QueryTypes.SELECT },
  );

  return Number(row?.maxSequence ?? 0);
};

export const listHouseIdsForBillingPeriod = async (
  periodStart: string,
  periodEnd: string,
): Promise<number[]> => {
  const rows = await sequelize.query<{ houseId: number }>(
    `SELECT DISTINCT r.houseId
       FROM contracts c
       JOIN rooms r ON r.id = c.roomId
      WHERE c.status IN ('active', 'finished', 'liquidated', 'terminated')
        AND c.startDate <= :periodEnd
        AND (COALESCE(c.terminatedAt, c.endDate) IS NULL OR COALESCE(c.terminatedAt, c.endDate) >= :periodStart)`,
    { replacements: { periodStart, periodEnd }, type: QueryTypes.SELECT },
  );

  return rows.map((row) => Number(row.houseId));
};

