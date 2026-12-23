import { QueryTypes, type Sequelize } from 'sequelize';

import { normalizeVietnamesePhone } from '../../utils/phone';

/**
 * Monotonic sequence shared by every factory in the current test file.
 * `resetDatabase()` truncates tables but not this counter, so generated
 * business keys never collide across tests.
 */
let sequence = 0;

export const nextSequence = (): number => {
  sequence += 1;
  return sequence;
};

export const daysFromNow = (days: number): Date => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date;
};

/**
 * Production stores phones in E.164 form because the API validators normalize
 * them. Tests that go through the HTTP layer must seed users the same way for
 * login lookups to match.
 */
export const toE164Phone = (localPhone: string): string => {
  const normalized = normalizeVietnamesePhone(localPhone);

  if (!normalized.ok) {
    throw new Error(`Invalid test phone number: ${normalized.reason}`);
  }

  return normalized.value;
};

const pad = (value: number): string => String(value).padStart(2, '0');

/**
 * Sequelize escapes `Date` values inside `replacements` using the process local
 * timezone, while the connection/model layer uses `timezone: '+00:00'`. Sending
 * an explicit UTC string keeps raw inserts consistent with model queries.
 */
const toSqlDate = (date: Date): string =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
  `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;

const toReplacement = (value: unknown): unknown =>
  value instanceof Date ? toSqlDate(value) : value;

export const insertRow = async (
  sequelize: Sequelize,
  table: string,
  data: Record<string, unknown>,
): Promise<number> => {
  const columns = Object.keys(data);
  const placeholders = columns.map(() => '?').join(', ');
  const sql =
    `INSERT INTO \`${table}\` (` +
    columns.map((column) => `\`${column}\``).join(', ') +
    `) VALUES (${placeholders})`;

  const [insertId] = await sequelize.query(sql, {
    replacements: columns.map((column) => toReplacement(data[column])),
    type: QueryTypes.INSERT,
  });

  return Number(insertId);
};

export const updateRow = async (
  sequelize: Sequelize,
  table: string,
  id: number,
  data: Record<string, unknown>,
): Promise<void> => {
  const columns = Object.keys(data);
  const assignments = columns.map((column) => `\`${column}\` = ?`).join(', ');

  await sequelize.query(`UPDATE \`${table}\` SET ${assignments} WHERE id = ?`, {
    replacements: [...columns.map((column) => toReplacement(data[column])), id],
    type: QueryTypes.UPDATE,
  });
};

export interface UserOverrides {
  fullName?: string;
  phone?: string;
  email?: string | null;
  password?: string;
  status?: 'active' | 'locked';
  phoneVerifiedAt?: Date | null;
  emailVerifiedAt?: Date | null;
}

export const createUser = async (
  sequelize: Sequelize,
  overrides: UserOverrides = {},
): Promise<number> => {
  const n = nextSequence();

  return insertRow(sequelize, 'users', {
    fullName: overrides.fullName ?? `Test User ${n}`,
    phone: overrides.phone ?? `09${String(n).padStart(8, '0').slice(-8)}`,
    email: overrides.email === undefined ? `user${n}@example.com` : overrides.email,
    password: overrides.password ?? 'test-password-hash',
    status: overrides.status ?? 'active',
    phoneVerifiedAt: overrides.phoneVerifiedAt ?? new Date(),
    emailVerifiedAt: overrides.emailVerifiedAt ?? null,
  });
};

export type KycStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

/**
 * The property write APIs now require the house owner to have an approved
 * landlord profile. Seeding it here keeps existing fixtures usable.
 */
export const ensureLandlordProfile = async (
  sequelize: Sequelize,
  userId: number,
  kycStatus: KycStatus = 'approved',
): Promise<void> => {
  await sequelize.query(
    'INSERT INTO `landlord_profiles` (`userId`, `displayName`, `kycStatus`) VALUES (?, ?, ?) ' +
      'ON DUPLICATE KEY UPDATE `kycStatus` = VALUES(`kycStatus`)',
    {
      replacements: [userId, `Test Landlord ${userId}`, kycStatus],
      type: QueryTypes.INSERT,
    },
  );
};

export type PropertyTypeOverride =
  | 'phong_tro'
  | 'nha_nguyen_can'
  | 'can_ho_chung_cu'
  | 'can_ho_mini'
  | 'can_ho_dich_vu';

export interface HouseOverrides {
  name?: string;
  slug?: string;
  address?: string;
  provinceName?: string;
  wardName?: string;
  listingStatus?: 'draft' | 'pending_review' | 'published' | 'hidden' | 'rejected';
  allowDirectPayment?: boolean;
  propertyType?: PropertyTypeOverride;
}

export const createHouse = async (
  sequelize: Sequelize,
  landlordId: number,
  overrides: HouseOverrides = {},
): Promise<number> => {
  const n = nextSequence();

  await ensureLandlordProfile(sequelize, landlordId);

  return insertRow(sequelize, 'houses', {
    landlordId,
    name: overrides.name ?? `House ${n}`,
    slug: overrides.slug ?? `house-${n}`,
    address: overrides.address ?? `${n} Test Street`,
    provinceName: overrides.provinceName ?? 'Hồ Chí Minh',
    wardName: overrides.wardName ?? 'Bến Nghé',
    listingStatus: overrides.listingStatus ?? 'published',
    allowDirectPayment: overrides.allowDirectPayment ?? true,
    propertyType: overrides.propertyType ?? 'phong_tro',
  });
};

export interface RoomOverrides {
  roomNumber?: string;
  priceRoom?: string;
  depositAmount?: string;
  maxPeople?: number;
  currentPeople?: number;
  status?: 'available' | 'reserved' | 'partially_rented' | 'full' | 'maintenance';
  propertyType?: PropertyTypeOverride;
  /** When true (default) the room gets an active paid listing so it is publicly reachable. */
  paidListing?: boolean;
  /** Defaults to true in tests so rooms are publicly reachable as before. */
  isListed?: boolean;
}

export const createRoom = async (
  sequelize: Sequelize,
  houseId: number,
  overrides: RoomOverrides = {},
): Promise<number> => {
  const n = nextSequence();

  const roomId = await insertRow(sequelize, 'rooms', {
    houseId,
    roomNumber: overrides.roomNumber ?? `R${n}`,
    priceRoom: overrides.priceRoom ?? '3000000.00',
    depositAmount: overrides.depositAmount ?? '3000000.00',
    maxPeople: overrides.maxPeople ?? 3,
    currentPeople: overrides.currentPeople ?? 0,
    status: overrides.status ?? 'available',
    propertyType: overrides.propertyType ?? 'phong_tro',
    isListed: overrides.isListed ?? true,
  });

  if (overrides.paidListing ?? true) {
    await createActivePaidListingForRoom(sequelize, roomId);
  }

  return roomId;
};

export interface MediaAssetOverrides {
  purpose?: 'avatar' | 'house' | 'room' | 'maintenance' | 'payment_proof' | 'meter_reading' | 'kyc' | 'contract_pdf' | 'handover' | 'chat_attachment' | 'app_logo' | 'bank_qr';
  status?: 'pending' | 'verifying' | 'uploaded' | 'attached' | 'delete_pending' | 'deleted' | 'failed';
  format?: string;
  mimeType?: string;
  bytes?: number;
}

export const createMediaAsset = async (
  sequelize: Sequelize,
  uploadedBy: number | null,
  overrides: MediaAssetOverrides = {},
): Promise<number> => {
  const n = nextSequence();
  const purpose = overrides.purpose ?? 'house';

  return insertRow(sequelize, 'media_assets', {
    publicId: `test/${purpose}/${n}`,
    resourceType: 'image',
    deliveryType: 'upload',
    format: overrides.format ?? 'jpg',
    mimeType: overrides.mimeType ?? 'image/jpeg',
    bytes: overrides.bytes ?? 1024,
    purpose,
    status: overrides.status ?? 'uploaded',
    uploadedBy,
  });
};

export const createHouseImage = async (
  sequelize: Sequelize,
  houseId: number,
  mediaId: number,
  overrides: { isPrimary?: boolean; sortOrder?: number } = {},
): Promise<number> =>
  insertRow(sequelize, 'house_images', {
    houseId,
    mediaId,
    isPrimary: overrides.isPrimary ?? false,
    sortOrder: overrides.sortOrder ?? 0,
  });

export const createRoomImage = async (
  sequelize: Sequelize,
  roomId: number,
  mediaId: number,
  overrides: { isPrimary?: boolean; sortOrder?: number } = {},
): Promise<number> =>
  insertRow(sequelize, 'room_images', {
    roomId,
    mediaId,
    isPrimary: overrides.isPrimary ?? false,
    sortOrder: overrides.sortOrder ?? 0,
  });

export const createAmenity = async (
  sequelize: Sequelize,
  overrides: { name?: string; icon?: string | null } = {},
): Promise<number> =>
  insertRow(sequelize, 'amenities', {
    name: overrides.name ?? `Amenity ${nextSequence()}`,
    icon: overrides.icon ?? null,
  });

export const createRoomAmenity = async (
  sequelize: Sequelize,
  params: { roomId: number; amenityId: number },
): Promise<void> => {
  await insertRow(sequelize, 'room_amenities', {
    roomId: params.roomId,
    amenityId: params.amenityId,
  });
};

export interface ServiceOverrides {
  name?: string;
  unit?: string;
  price?: string;
  calcType?: 'meter' | 'per_person' | 'per_room' | 'per_quantity';
}

export const createService = async (
  sequelize: Sequelize,
  houseId: number,
  overrides: ServiceOverrides = {},
): Promise<number> => {
  const n = nextSequence();

  return insertRow(sequelize, 'services', {
    houseId,
    name: overrides.name ?? `Service ${n}`,
    unit: overrides.unit ?? 'kWh',
    price: overrides.price ?? '3500.00',
    calcType: overrides.calcType ?? 'meter',
  });
};

export interface ContractOverrides {
  contractCode?: string;
  startDate?: string;
  endDate?: string | null;
  monthlyRent?: string;
  depositAmount?: string;
  paymentCycle?: number;
  paymentDueDay?: number;
  status?: 'draft' | 'pending_signature' | 'active' | 'finished' | 'terminated' | 'liquidated';
}

export const createContract = async (
  sequelize: Sequelize,
  params: { roomId: number; landlordId: number; tenantId: number },
  overrides: ContractOverrides = {},
): Promise<number> => {
  const n = nextSequence();

  return insertRow(sequelize, 'contracts', {
    contractCode: overrides.contractCode ?? `HD-${n}`,
    roomId: params.roomId,
    landlordId: params.landlordId,
    tenantId: params.tenantId,
    startDate: overrides.startDate ?? '2026-01-01',
    endDate: overrides.endDate === undefined ? '2027-01-01' : overrides.endDate,
    monthlyRent: overrides.monthlyRent ?? '3000000.00',
    depositAmount: overrides.depositAmount ?? '3000000.00',
    paymentCycle: overrides.paymentCycle ?? 1,
    paymentDueDay: overrides.paymentDueDay ?? 5,
    status: overrides.status ?? 'active',
  });
};

export interface DepositOverrides {
  depositCode?: string;
  amount?: string;
  status?: 'pending' | 'held' | 'converted' | 'refunded' | 'forfeited' | 'expired' | 'canceled';
  expiredAt?: Date;
}

export const createDeposit = async (
  sequelize: Sequelize,
  params: { userId: number; roomId: number },
  overrides: DepositOverrides = {},
): Promise<number> => {
  const n = nextSequence();

  return insertRow(sequelize, 'deposits', {
    depositCode: overrides.depositCode ?? `COC-${n}`,
    userId: params.userId,
    roomId: params.roomId,
    amount: overrides.amount ?? '3000000.00',
    status: overrides.status ?? 'pending',
    expiredAt: overrides.expiredAt ?? daysFromNow(2),
  });
};

export interface BillOverrides {
  billCode?: string;
  billType?: 'monthly' | 'first' | 'final' | 'adhoc';
  month?: number;
  year?: number;
  periodStart?: string;
  periodEnd?: string;
  roomAmount?: string;
  serviceAmount?: string;
  otherAmount?: string;
  discountAmount?: string;
  lateFee?: string;
  totalAmount?: string;
  paidAmount?: string;
  status?: 'draft' | 'unpaid' | 'partial' | 'paid' | 'overdue' | 'canceled';
  dueDate?: string;
}

export const createBill = async (
  sequelize: Sequelize,
  params: { contractId: number; landlordId: number },
  overrides: BillOverrides = {},
): Promise<number> => {
  const n = nextSequence();
  const roomAmount = overrides.roomAmount ?? '3000000.00';
  const serviceAmount = overrides.serviceAmount ?? '0.00';
  const otherAmount = overrides.otherAmount ?? '0.00';
  const discountAmount = overrides.discountAmount ?? '0.00';
  const lateFee = overrides.lateFee ?? '0.00';

  return insertRow(sequelize, 'bills', {
    billCode: overrides.billCode ?? `BILL-${n}`,
    contractId: params.contractId,
    landlordId: params.landlordId,
    billType: overrides.billType ?? 'monthly',
    month: overrides.month ?? 1,
    year: overrides.year ?? 2026,
    periodStart: overrides.periodStart ?? '2026-01-01',
    periodEnd: overrides.periodEnd ?? '2026-01-31',
    roomAmount,
    serviceAmount,
    otherAmount,
    discountAmount,
    lateFee,
    totalAmount: overrides.totalAmount ?? '3000000.00',
    paidAmount: overrides.paidAmount ?? '0.00',
    status: overrides.status ?? 'unpaid',
    dueDate: overrides.dueDate ?? '2026-01-31',
  });
};

export interface PaymentOverrides {
  paymentCode?: string;
  billId?: number | null;
  depositId?: number | null;
  amount?: string;
  method?: 'cash' | 'bank_transfer' | 'deposit_offset';
  status?: 'pending' | 'awaiting_confirmation' | 'success' | 'failed' | 'canceled' | 'refunded';
  idempotencyKey?: string | null;
}

export const createPayment = async (
  sequelize: Sequelize,
  params: { payerId: number; landlordId: number },
  overrides: PaymentOverrides = {},
): Promise<number> => {
  const n = nextSequence();

  return insertRow(sequelize, 'payments', {
    paymentCode: overrides.paymentCode ?? `PAY-${n}`,
    billId: overrides.billId ?? null,
    depositId: overrides.depositId ?? null,
    payerId: params.payerId,
    landlordId: params.landlordId,
    amount: overrides.amount ?? '3000000.00',
    method: overrides.method ?? 'cash',
    status: overrides.status ?? 'success',
    idempotencyKey: overrides.idempotencyKey ?? null,
  });
};

export interface BankAccountOverrides {
  ownerType?: 'platform' | 'landlord';
  bankName?: string;
  accountNumber?: string;
  accountHolder?: string;
  isDefault?: boolean;
  isActive?: boolean;
}

export const createBankAccount = async (
  sequelize: Sequelize,
  userId: number | null,
  overrides: BankAccountOverrides = {},
): Promise<number> => {
  const n = nextSequence();
  const ownerType = overrides.ownerType ?? 'landlord';

  return insertRow(sequelize, 'bank_accounts', {
    ownerType,
    userId: ownerType === 'platform' ? null : userId,
    bankName: overrides.bankName ?? 'Vietcombank',
    accountNumber: overrides.accountNumber ?? `01234567${n}`,
    accountHolder: overrides.accountHolder ?? 'TEST USER',
    isDefault: overrides.isDefault ?? false,
    isActive: overrides.isActive ?? true,
  });
};

export interface RefundTransferOverrides {
  amount?: string;
  transferMethod?: 'cash' | 'bank_transfer';
  transferCode?: string | null;
  idempotencyKey?: string | null;
  status?: 'pending' | 'success' | 'failed' | 'canceled';
  confirmedAt?: Date | null;
}

export const createRefundTransfer = async (
  sequelize: Sequelize,
  depositId: number,
  overrides: RefundTransferOverrides = {},
): Promise<number> => {
  const n = nextSequence();
  const status = overrides.status ?? 'success';

  return insertRow(sequelize, 'deposit_refund_transfers', {
    depositId,
    amount: overrides.amount ?? '1000000.00',
    transferMethod: overrides.transferMethod ?? 'bank_transfer',
    transferCode: overrides.transferCode === undefined ? `TRF-${n}` : overrides.transferCode,
    idempotencyKey: overrides.idempotencyKey === undefined ? null : overrides.idempotencyKey,
    status,
    confirmedAt:
      overrides.confirmedAt === undefined
        ? status === 'success'
          ? new Date()
          : null
        : overrides.confirmedAt,
  });
};

export const createRoomService = async (
  sequelize: Sequelize,
  params: { roomId: number; serviceId: number; houseId: number },
  overrides: { quantity?: string; customPrice?: string | null } = {},
): Promise<void> => {
  await insertRow(sequelize, 'room_services', {
    roomId: params.roomId,
    serviceId: params.serviceId,
    houseId: params.houseId,
    quantity: overrides.quantity ?? '1.00',
    customPrice: overrides.customPrice ?? null,
  });
};

export const createUsage = async (
  sequelize: Sequelize,
  params: { roomId: number; serviceId: number },
  overrides: {
    readingType?: 'monthly' | 'move_in' | 'move_out';
    month?: number;
    year?: number;
    oldValue?: string;
    newValue?: string;
    isMeterReset?: boolean;
    usageValue?: string;
    billId?: number | null;
  } = {},
): Promise<number> => {
  return insertRow(sequelize, 'electric_water_usage', {
    roomId: params.roomId,
    serviceId: params.serviceId,
    readingType: overrides.readingType ?? 'monthly',
    month: overrides.month ?? 1,
    year: overrides.year ?? 2026,
    oldValue: overrides.oldValue ?? '100.00',
    newValue: overrides.newValue ?? '150.00',
    isMeterReset: overrides.isMeterReset ?? false,
    usageValue: overrides.usageValue ?? '50.00',
    billId: overrides.billId ?? null,
  });
};

export const createContractSettlement = async (
  sequelize: Sequelize,
  contractId: number,
  overrides: {
    depositHeld?: string;
    damageDeduction?: string;
    unpaidDeduction?: string;
    otherDeduction?: string;
    refundAmount?: string;
    amountDue?: string;
    status?: 'draft' | 'confirmed' | 'completed';
  } = {},
): Promise<number> => {
  return insertRow(sequelize, 'contract_settlements', {
    contractId,
    depositHeld: overrides.depositHeld ?? '3000000.00',
    damageDeduction: overrides.damageDeduction ?? '0.00',
    unpaidDeduction: overrides.unpaidDeduction ?? '0.00',
    otherDeduction: overrides.otherDeduction ?? '0.00',
    refundAmount: overrides.refundAmount ?? '3000000.00',
    amountDue: overrides.amountDue ?? '0.00',
    status: overrides.status ?? 'draft',
  });
};

export const createRentalRequest = async (
  sequelize: Sequelize,
  params: { userId: number; roomId: number },
  overrides: { appointmentDate?: Date; status?: string } = {},
): Promise<number> => {
  return insertRow(sequelize, 'rental_requests', {
    userId: params.userId,
    roomId: params.roomId,
    appointmentDate: overrides.appointmentDate ?? daysFromNow(1),
    status: overrides.status ?? 'pending',
  });
};

export const createMaintenanceRequest = async (
  sequelize: Sequelize,
  params: { roomId: number; tenantId: number; contractId?: number | null },
  overrides: { title?: string; status?: string } = {},
): Promise<number> => {
  const n = nextSequence();

  return insertRow(sequelize, 'maintenance_requests', {
    roomId: params.roomId,
    tenantId: params.tenantId,
    contractId: params.contractId ?? null,
    title: overrides.title ?? `Maintenance ${n}`,
    status: overrides.status ?? 'open',
  });
};

export const createReview = async (
  sequelize: Sequelize,
  params: { houseId: number; userId: number; contractId: number },
  overrides: { rating?: number } = {},
): Promise<number> => {
  return insertRow(sequelize, 'reviews', {
    houseId: params.houseId,
    userId: params.userId,
    contractId: params.contractId,
    rating: overrides.rating ?? 5,
  });
};

export const createConversation = async (
  sequelize: Sequelize,
  params: { houseId: number; tenantId: number; landlordId: number },
  overrides: { roomId?: number | null } = {},
): Promise<number> => {
  return insertRow(sequelize, 'conversations', {
    houseId: params.houseId,
    roomId: overrides.roomId ?? null,
    tenantId: params.tenantId,
    landlordId: params.landlordId,
  });
};

export const createHandoverRecord = async (
  sequelize: Sequelize,
  contractId: number,
  overrides: {
    type?: 'move_in' | 'move_out';
    handoverAt?: Date;
    tenantSignedAt?: Date | null;
    landlordSignedAt?: Date | null;
  } = {},
): Promise<number> => {
  return insertRow(sequelize, 'handover_records', {
    contractId,
    type: overrides.type ?? 'move_in',
    handoverAt: overrides.handoverAt ?? new Date(),
    tenantSignedAt: overrides.tenantSignedAt ?? null,
    landlordSignedAt: overrides.landlordSignedAt ?? null,
  });
};

export const createMoveOutRequest = async (
  sequelize: Sequelize,
  params: { contractId: number; requestedBy: number },
  overrides: { expectedMoveOutDate?: string; status?: string } = {},
): Promise<number> => {
  return insertRow(sequelize, 'move_out_requests', {
    contractId: params.contractId,
    requestedBy: params.requestedBy,
    expectedMoveOutDate: overrides.expectedMoveOutDate ?? '2026-12-01',
    status: overrides.status ?? 'pending',
  });
};

export const createPaymentAllocation = async (
  sequelize: Sequelize,
  params: { paymentId: number; billId: number },
  overrides: { amount?: string } = {},
): Promise<number> => {
  return insertRow(sequelize, 'payment_allocations', {
    paymentId: params.paymentId,
    billId: params.billId,
    amount: overrides.amount ?? '1000.00',
  });
};

export const createRoleAssignment = async (
  sequelize: Sequelize,
  params: {
    userId: number;
    roleId: number;
    scopeType: 'platform' | 'self';
  },
): Promise<number> => {
  return insertRow(sequelize, 'user_roles', {
    userId: params.userId,
    roleId: params.roleId,
    scopeType: params.scopeType,
  });
};

export interface ListingPackageOverrides {
  code?: string;
  name?: string;
  tier?: 'normal' | 'vip';
  category?: string | null;
  durationDays?: number;
  price?: string;
  isActive?: boolean;
  sortOrder?: number;
}

export const createListingPackage = async (
  sequelize: Sequelize,
  overrides: ListingPackageOverrides = {},
): Promise<number> => {
  const n = nextSequence();

  return insertRow(sequelize, 'listing_packages', {
    code: overrides.code ?? `pkg_${n}`,
    name: overrides.name ?? `Listing Package ${n}`,
    tier: overrides.tier ?? 'normal',
    category: overrides.category ?? null,
    durationDays: overrides.durationDays ?? 30,
    price: overrides.price ?? '50000.00',
    isActive: overrides.isActive ?? true,
    sortOrder: overrides.sortOrder ?? 0,
  });
};

export const createListingBoostPrice = async (
  sequelize: Sequelize,
  packageId: number,
  overrides: { price?: string; durationDays?: number; isActive?: boolean } = {},
): Promise<number> => {
  return insertRow(sequelize, 'listing_boost_prices', {
    packageId,
    price: overrides.price ?? '30000.00',
    durationDays: overrides.durationDays ?? 7,
    isActive: overrides.isActive ?? true,
  });
};

export interface ListingOverrides {
  houseId?: number | null;
  roomId?: number | null;
  category?: string;
  title?: string;
  slug?: string;
  description?: string;
  price?: string;
  depositAmount?: string | null;
  area?: string | null;
  address?: string;
  provinceName?: string;
  districtName?: string | null;
  wardName?: string | null;
  contactName?: string;
  contactPhone?: string;
  status?:
    | 'draft'
    | 'pending_payment'
    | 'pending_review'
    | 'published'
    | 'rejected'
    | 'expired'
    | 'hidden'
    | 'canceled';
  tier?: 'normal' | 'vip';
  packageId?: number | null;
  publishedAt?: Date | null;
  expiresAt?: Date | null;
  boostUntil?: Date | null;
}

export const createListing = async (
  sequelize: Sequelize,
  userId: number,
  overrides: ListingOverrides = {},
): Promise<number> => {
  const n = nextSequence();

  return insertRow(sequelize, 'listings', {
    userId,
    houseId: overrides.houseId ?? null,
    roomId: overrides.roomId ?? null,
    category: overrides.category ?? 'phong_tro',
    title: overrides.title ?? `Test Listing ${n}`,
    slug: overrides.slug ?? `test-listing-${n}`,
    description: overrides.description ?? 'Test listing description',
    price: overrides.price ?? '3000000.00',
    depositAmount: overrides.depositAmount ?? null,
    area: overrides.area ?? null,
    address: overrides.address ?? '123 Test Street',
    provinceName: overrides.provinceName ?? 'Ha Noi',
    districtName: overrides.districtName ?? null,
    wardName: overrides.wardName ?? null,
    contactName: overrides.contactName ?? 'Test Contact',
    contactPhone: overrides.contactPhone ?? '0900000000',
    status: overrides.status ?? 'draft',
    tier: overrides.tier ?? 'normal',
    packageId: overrides.packageId ?? null,
    publishedAt: overrides.publishedAt ?? null,
    expiresAt: overrides.expiresAt ?? null,
    boostUntil: overrides.boostUntil ?? null,
  });
};

/**
 * Creates a published listing backed by a successful order for a room, so the
 * room passes the "active paid listing" gate used by the public catalog.
 */
export const createActivePaidListingForRoom = async (
  sequelize: Sequelize,
  roomId: number,
  overrides: { expiresInDays?: number; expired?: boolean } = {},
): Promise<number> => {
  const n = nextSequence();

  const rows = await sequelize.query<{ houseId: number; landlordId: number }>(
    'SELECT r.houseId, h.landlordId FROM rooms r JOIN houses h ON h.id = r.houseId WHERE r.id = ? LIMIT 1',
    { replacements: [roomId], type: QueryTypes.SELECT },
  );
  const room = rows[0];

  if (room === undefined) {
    throw new Error(`Room ${roomId} not found for listing`);
  }

  const packageId = await createListingPackage(sequelize);
  const days = overrides.expiresInDays ?? 30;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  const listingId = await createListing(sequelize, Number(room.landlordId), {
    houseId: Number(room.houseId),
    roomId,
    status: 'published',
    packageId,
    publishedAt: new Date(),
    expiresAt,
  });

  await insertRow(sequelize, 'listing_orders', {
    orderCode: `ORD${Date.now()}${n}`,
    listingId,
    userId: Number(room.landlordId),
    packageId,
    tier: 'normal',
    durationDays: days,
    orderType: 'new',
    amount: '50000.00',
    vatPercent: '0',
    vatAmount: '0',
    totalAmount: '50000.00',
    status: 'success',
    provider: 'vnpay',
    idempotencyKey: `idem-${listingId}-${n}`,
    paidAt: new Date(),
  });

  return listingId;
};

export const findRoleId = async (
  sequelize: Sequelize,
  name: 'admin' | 'landlord' | 'tenant',
): Promise<number> => {
  const rows = await sequelize.query<{ id: number }>(
    'SELECT id FROM roles WHERE name = ? LIMIT 1',
    { replacements: [name], type: QueryTypes.SELECT },
  );

  const role = rows[0];

  if (role === undefined) {
    throw new Error(`Seed role not found: ${name}`);
  }

  return Number(role.id);
};
