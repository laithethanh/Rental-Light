import { fakerVI as faker } from '@faker-js/faker';
import { QueryTypes, type Model, type ModelStatic } from 'sequelize';
import Decimal from 'decimal.js';
import { sequelize } from '../../models';

export { faker };

export const CHUNK_SIZE = 250;
export const SEED = 20261210;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const NOW = new Date();

faker.seed(SEED);

export const pick = <T>(values: readonly T[]): T => {
  if (values.length === 0) {
    throw new Error('Cannot pick from an empty list');
  }

  return values[faker.number.int({ min: 0, max: values.length - 1 })] as T;
};

export const chance = (probability: number): boolean => faker.number.float() < probability;

export const chunkArray = <T>(values: T[], size = CHUNK_SIZE): T[][] => {
  const chunks: T[][] = [];

  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size));
  }

  return chunks;
};

export const insertRows = async (
  model: ModelStatic<Model>,
  rows: object[],
): Promise<void> => {
  for (const chunk of chunkArray(rows)) {
    await model.bulkCreate(chunk as never[], { validate: false });
  }
};

export const queryIds = async (table: string): Promise<number[]> => {
  const rows = await sequelize.query<{ id: number }>(
    `SELECT id FROM \`${table}\` ORDER BY id ASC`,
    { type: QueryTypes.SELECT },
  );

  return rows.map((row) => Number(row.id));
};

export const dateAgo = (days: number): Date => new Date(NOW.getTime() - days * DAY_MS);
export const dateAhead = (days: number): Date => new Date(NOW.getTime() + days * DAY_MS);
export const dateOnly = (value: Date): string => value.toISOString().slice(0, 10);

export const money = (min: number, max: number, step = 50_000): string => {
  const low = Math.ceil(min / step);
  const high = Math.floor(max / step);
  return new Decimal(faker.number.int({ min: low, max: high }) * step).toFixed(2);
};

export const fixedMoney = (value: string | number | Decimal): string =>
  new Decimal(value).toFixed(2);

export const sumMoney = (values: Array<string | number | Decimal>): Decimal =>
  values.reduce<Decimal>((total, value) => total.plus(value), new Decimal(0));

export const phoneFor = (index: number): string =>
  `+849${String(10_000_000 + index).slice(-8)}`;

export const emailFor = (kind: string, index: number): string =>
  `${kind}${index}@seed.rental.local`;

export const idCardFor = (index: number): string =>
  `079${String(100_000_000 + index).slice(-9)}`;

export const bankAccountFor = (index: number): string =>
  String(10_000_000_000 + index);

export const slugify = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180);

export interface SeedUser {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  status: string;
  kind: 'admin' | 'landlord' | 'tenant' | 'staff';
}

export interface HouseRef {
  id: number;
  landlordId: number;
  name: string;
  provinceName: string;
  wardName: string | null;
  defaultBankAccountId: number | null;
}

export interface RoomRef {
  id: number;
  houseId: number;
  roomNumber: string;
  priceRoom: string;
  depositAmount: string;
  maxPeople: number;
}

export interface ServiceRef {
  id: number;
  houseId: number;
  name: string;
  unit: string;
  price: string;
  calcType: string;
}

export interface ContractRef {
  id: number;
  roomId: number;
  landlordId: number;
  tenantId: number;
  monthlyRent: string;
  depositAmount: string;
  status: string;
  startDate: string;
  endDate: string | null;
}

export interface BillRef {
  id: number;
  contractId: number;
  landlordId: number;
  totalAmount: string;
  status: string;
}

export interface PaymentRef {
  id: number;
  billId: number | null;
  depositId: number | null;
  payerId: number;
  landlordId: number;
  amount: string;
  collectionMode: 'direct' | 'platform';
  status: string;
}

export interface DepositRef {
  id: number;
  userId: number;
  roomId: number;
  contractId: number | null;
  amount: string;
  status: string;
}
