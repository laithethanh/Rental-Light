import { QueryTypes } from 'sequelize';
import Decimal from 'decimal.js';
import {
  LandlordSubscription,
  Listing,
  ListingAmenity,
  ListingFavorite,
  ListingImage,
  ListingOrder,
  ListingPackage,
  ListingBoostPrice,
  MediaAsset,
  PaymentWebhookEvent,
  Report,
  SubscriptionInvoice,
  SubscriptionInvoiceItem,
  SubscriptionPayment,
  sequelize,
} from '../../models';
import { getRegionCatalog, type RegionProvince, type RegionWard } from '../../services/region.service';
import type { AuthSeedResult } from './auth';
import type { PropertySeedResult } from './property';
import {
  chance,
  dateAgo,
  dateAhead,
  dateOnly,
  faker,
  insertRows,
  money,
  pick,
} from './context';

export interface ListingSeedResult {
  listings: number;
  listingOrders: number;
  subscriptions: number;
  subscriptionInvoices: number;
  subscriptionPayments: number;
}

const CATEGORIES = [
  'phong_tro',
  'o_ghep',
  'nha_nguyen_can',
  'can_ho_chung_cu',
  'can_ho_mini',
  'can_ho_dich_vu',
] as const;

const CATEGORY_LABEL: Record<(typeof CATEGORIES)[number], string> = {
  phong_tro: 'Phòng trọ',
  o_ghep: 'Ở ghép',
  nha_nguyen_can: 'Nhà nguyên căn',
  can_ho_chung_cu: 'Căn hộ chung cư',
  can_ho_mini: 'Căn hộ mini',
  can_ho_dich_vu: 'Căn hộ dịch vụ',
};

const LISTING_STATUSES = [
  'draft',
  'pending_payment',
  'pending_review',
  'published',
  'rejected',
  'expired',
  'hidden',
  'canceled',
] as const;

const OTHER_STATUSES = [
  'draft',
  'pending_payment',
  'pending_review',
  'rejected',
  'expired',
  'hidden',
  'canceled',
] as const;

const ORDER_STATUSES = ['pending', 'success', 'failed', 'canceled'] as const;
const ORDER_TYPES = ['new', 'renew', 'boost'] as const;
const WEBHOOK_STATUSES = ['received', 'processed', 'failed'] as const;
const SUBSCRIPTION_STATUSES = ['active', 'warning', 'locked', 'canceled'] as const;
const INVOICE_STATUSES = ['pending', 'paid', 'overdue', 'canceled'] as const;

const statusForListing = (index: number): (typeof LISTING_STATUSES)[number] => {
  const bucket = index % 12;
  if (bucket < 6) {
    return 'published';
  }
  return OTHER_STATUSES[index % OTHER_STATUSES.length] ?? 'draft';
};

const monthStart = (offset: number): Date => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
};

const monthEnd = (offset: number): Date => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset + 1, 0));
};

interface PackageRef {
  id: number;
  tier: string;
  category: string | null;
  durationDays: number;
  price: string;
}

const seedPackages = async (): Promise<PackageRef[]> => {
  const rows: Array<Record<string, unknown>> = [
    {
      code: 'normal_7',
      name: 'Tin thường 7 ngày',
      tier: 'normal',
      category: null,
      durationDays: 7,
      price: '20000.00',
      isActive: true,
      sortOrder: 10,
    },
    {
      code: 'normal_10',
      name: 'Tin thường 10 ngày',
      tier: 'normal',
      category: null,
      durationDays: 10,
      price: '30000.00',
      isActive: true,
      sortOrder: 15,
    },
    {
      code: 'normal_15',
      name: 'Tin thường 15 ngày',
      tier: 'normal',
      category: null,
      durationDays: 15,
      price: '40000.00',
      isActive: true,
      sortOrder: 17,
    },
    {
      code: 'normal_30',
      name: 'Tin thường 30 ngày',
      tier: 'normal',
      category: null,
      durationDays: 30,
      price: '50000.00',
      isActive: true,
      sortOrder: 20,
    },
    {
      code: 'vip_7',
      name: 'Tin VIP 7 ngày',
      tier: 'vip',
      category: null,
      durationDays: 7,
      price: '100000.00',
      isActive: true,
      sortOrder: 30,
    },
    {
      code: 'vip_10',
      name: 'Tin VIP 10 ngày',
      tier: 'vip',
      category: null,
      durationDays: 10,
      price: '150000.00',
      isActive: true,
      sortOrder: 33,
    },
    {
      code: 'vip_15',
      name: 'Tin VIP 15 ngày',
      tier: 'vip',
      category: null,
      durationDays: 15,
      price: '200000.00',
      isActive: true,
      sortOrder: 35,
    },
    {
      code: 'vip_30',
      name: 'Tin VIP 30 ngày',
      tier: 'vip',
      category: null,
      durationDays: 30,
      price: '300000.00',
      isActive: true,
      sortOrder: 40,
    },
  ];

  const existingPackageRows = await sequelize.query<{ code: string }>(
    'SELECT code FROM listing_packages',
    { type: QueryTypes.SELECT },
  );
  const existingCodes = new Set(existingPackageRows.map((row) => row.code));
  const missingRows = rows.filter((row) => !existingCodes.has(String(row.code)));
  if (missingRows.length > 0) {
    await insertRows(ListingPackage, missingRows);
  }

  const packages = await sequelize.query<{
    id: number;
    tier: string;
    category: string | null;
    durationDays: number;
    price: string;
  }>(
    'SELECT id, tier, category, durationDays, price FROM listing_packages ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );

  const byCode = new Map<string, number>();
  const dbRows = await sequelize.query<{ id: number; code: string }>(
    'SELECT id, code FROM listing_packages ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );
  for (const row of dbRows) {
    byCode.set(row.code, Number(row.id));
  }

  const vipBoost = [byCode.get('vip_7'), byCode.get('vip_30')].filter(
    (value): value is number => value !== undefined,
  );
  const existingBoostRows = await sequelize.query<{ packageId: number }>(
    'SELECT packageId FROM listing_boost_prices',
    { type: QueryTypes.SELECT },
  );
  const existingBoostIds = new Set(existingBoostRows.map((row) => Number(row.packageId)));
  const boostRows = vipBoost
    .map((packageId, index) => ({
      packageId,
      price: index === 0 ? '30000.00' : '50000.00',
      durationDays: 7,
      isActive: true,
      updatedAt: dateAgo(1),
    }))
    .filter((row) => !existingBoostIds.has(row.packageId));
  if (boostRows.length > 0) {
    await insertRows(ListingBoostPrice, boostRows);
  }

  return packages.map((row) => ({
    id: Number(row.id),
    tier: row.tier,
    category: row.category,
    durationDays: Number(row.durationDays),
    price: row.price,
  }));
};

const seedListingMedia = async (auth: AuthSeedResult): Promise<number[]> => {
  const uploaders = auth.landlords;
  const rows: Array<Record<string, unknown>> = [];
  for (let index = 0; index < 400; index += 1) {
    rows.push({
      publicId: `seed-listing-${index}`,
      assetId: null,
      resourceType: 'image',
      deliveryType: 'upload',
      format: 'jpg',
      mimeType: 'image/jpeg',
      bytes: faker.number.int({ min: 40_000, max: 1_800_000 }),
      width: faker.number.int({ min: 640, max: 2400 }),
      height: faker.number.int({ min: 480, max: 1800 }),
      sha256: null,
      purpose: 'listing',
      status: 'attached',
      uploadedBy: uploaders.length === 0 ? null : pick(uploaders).id,
      errorMessage: null,
      attachedAt: null,
      deletedAt: null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 120 })),
      updatedAt: dateAgo(1),
    });
  }

  await insertRows(MediaAsset, rows);
  const dbRows = await sequelize.query<{ id: number }>(
    "SELECT id FROM media_assets WHERE publicId LIKE 'seed-listing-%' ORDER BY id ASC",
    { type: QueryTypes.SELECT },
  );

  return dbRows.map((row) => Number(row.id));
};

const TENANT_LISTING_COUNT = 48;

const TENANT_TITLE_TEMPLATES: Record<(typeof CATEGORIES)[number], string[]> = {
  phong_tro: ['Cho thuê lại phòng trọ', 'Sang nhượng phòng trọ', 'Cho thuê phòng trọ giá rẻ'],
  o_ghep: ['Tìm bạn ở ghép', 'Cho thuê giường ở ghép', 'Cần người ở ghép'],
  nha_nguyen_can: ['Cho thuê lại nhà nguyên căn', 'Sang nhượng nhà nguyên căn'],
  can_ho_chung_cu: ['Cho thuê lại căn hộ chung cư', 'Sang nhượng căn hộ chung cư'],
  can_ho_mini: ['Sang nhượng căn hộ mini', 'Cho thuê căn hộ mini'],
  can_ho_dich_vu: ['Cho thuê căn hộ dịch vụ', 'Sang nhượng căn hộ dịch vụ'],
};

/**
 * Tin do người dùng thường (không phải chủ trọ) đăng: không gắn nhà/phòng
 * (houseId = roomId = null). Đây là các tin sang nhượng / ở ghép / cho thuê lại
 * và được public catalog hiển thị nhờ nhánh "(houseId IS NULL AND roomId IS NULL)".
 */
const buildTenantListingRows = (
  auth: AuthSeedResult,
  packages: PackageRef[],
): Array<Record<string, unknown>> => {
  if (auth.tenants.length === 0) return [];

  const provinces = getRegionCatalog().provinces;
  const normalPackages = packages.filter((pkg) => pkg.tier === 'normal');
  const vipPackages = packages.filter((pkg) => pkg.tier === 'vip');
  const rows: Array<Record<string, unknown>> = [];

  for (let index = 0; index < TENANT_LISTING_COUNT; index += 1) {
    const tenant = auth.tenants[(index * 7) % auth.tenants.length];
    if (tenant === undefined) continue;

    const category = CATEGORIES[index % CATEGORIES.length] ?? 'phong_tro';
    const province = provinces[index % provinces.length] as RegionProvince;
    const ward = pick(province.wards) as RegionWard;
    const bucket = index % 10;
    const status = bucket < 7 ? 'published' : bucket < 9 ? 'expired' : 'hidden';
    const tier = index % 6 === 0 ? 'vip' : 'normal';
    const hasPackage = status === 'published' || status === 'expired' || status === 'hidden';
    const packageBucket = tier === 'vip' ? vipPackages : normalPackages;
    const pkg =
      hasPackage && packageBucket.length > 0
        ? packageBucket[index % packageBucket.length]
        : null;
    const publishedAt = hasPackage
      ? dateAgo(faker.number.int({ min: 1, max: 120 }))
      : null;
    const title = `${pick(TENANT_TITLE_TEMPLATES[category])} ${ward.name} - ${province.name}`;
    const price = money(1_200_000, 6_500_000, 100_000);

    rows.push({
      userId: tenant.id,
      houseId: null,
      roomId: null,
      category,
      title,
      slug: `tin-nt-${tenant.id}-${index}`,
      description: `${faker.lorem.paragraph()} ${title}. Liên hệ ${tenant.fullName} để xem và nhận phòng.`,
      price,
      depositAmount: chance(0.5) ? price : null,
      area: faker.number.int({ min: 12, max: 50 }),
      address: faker.location.streetAddress(),
      provinceName: province.name,
      districtName: null,
      wardName: ward.name,
      latitude: null,
      longitude: null,
      contactName: tenant.fullName,
      contactPhone: tenant.phone,
      status,
      tier,
      packageId: pkg?.id ?? null,
      publishedAt,
      expiresAt:
        status === 'published'
          ? dateAhead(faker.number.int({ min: 1, max: 30 }))
          : status === 'expired'
            ? dateAgo(faker.number.int({ min: 1, max: 20 }))
            : null,
      boostUntil:
        tier === 'vip' && status === 'published' && chance(0.5)
          ? dateAhead(faker.number.int({ min: 1, max: 15 }))
          : null,
      rejectReason: null,
      reviewedBy: hasPackage ? auth.admins[0]?.id ?? null : null,
      reviewedAt: hasPackage ? dateAgo(faker.number.int({ min: 1, max: 60 })) : null,
      viewCount: hasPackage ? faker.number.int({ min: 3, max: 4_000 }) : 0,
      deletedAt: null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 150 })),
      updatedAt: dateAgo(faker.number.int({ min: 0, max: 15 })),
    });
  }

  return rows;
};

const seedListings = async (
  auth: AuthSeedResult,
  property: PropertySeedResult,
  packages: PackageRef[],
): Promise<number[]> => {
  const landlordById = new Map(auth.landlords.map((user) => [user.id, user]));
  const houseById = new Map(property.houses.map((house) => [house.id, house]));
  const normalPackages = packages.filter((pkg) => pkg.tier === 'normal');
  const vipPackages = packages.filter((pkg) => pkg.tier === 'vip');

  const rows: Array<Record<string, unknown>> = [];

  property.rooms.forEach((room, index) => {
    const house = houseById.get(room.houseId);
    const landlord = house === undefined ? undefined : landlordById.get(house.landlordId);
    if (house === undefined || landlord === undefined) {
      return;
    }

    const status = statusForListing(index);
    const tier = index % 5 === 0 ? 'vip' : 'normal';
    const category = CATEGORIES[index % CATEGORIES.length] ?? 'phong_tro';
    const hasPackage =
      status === 'published' ||
      status === 'pending_payment' ||
      status === 'expired' ||
      status === 'hidden';
    const bucket = (tier === 'vip' ? vipPackages : normalPackages);
    const pkg = hasPackage && bucket.length > 0 ? bucket[index % bucket.length] : null;
    const publishedAt =
      status === 'published' || status === 'hidden' || status === 'expired'
        ? dateAgo(faker.number.int({ min: 1, max: 200 }))
        : null;

    rows.push({
      userId: landlord.id,
      houseId: house.id,
      roomId: room.id,
      category,
      title: `${CATEGORY_LABEL[category]} ${room.roomNumber} - ${house.name}`,
      slug: `tin-${room.id}-${index}`,
      description: `${faker.lorem.paragraph()} Phòng ${room.roomNumber} tại ${house.name}, ${house.wardName ?? ''} ${house.provinceName}.`,
      price: room.priceRoom,
      depositAmount: room.depositAmount,
      area: faker.number.int({ min: 15, max: 45 }),
      address: house.name,
      provinceName: house.provinceName,
      districtName: null,
      wardName: house.wardName,
      latitude: null,
      longitude: null,
      contactName: landlord.fullName,
      contactPhone: landlord.phone,
      status,
      tier,
      packageId: pkg?.id ?? null,
      publishedAt,
      expiresAt:
        status === 'published'
          ? dateAhead(faker.number.int({ min: 1, max: 30 }))
          : status === 'expired'
            ? dateAgo(faker.number.int({ min: 1, max: 20 }))
            : null,
      boostUntil:
        tier === 'vip' && status === 'published' && chance(0.6)
          ? dateAhead(faker.number.int({ min: 1, max: 15 }))
          : null,
      rejectReason: status === 'rejected' ? 'Hình ảnh và mô tả chưa đạt yêu cầu' : null,
      reviewedBy:
        status === 'published' || status === 'hidden' || status === 'rejected'
          ? auth.admins[0]?.id ?? null
          : null,
      reviewedAt:
        status === 'published' || status === 'hidden' || status === 'rejected'
          ? dateAgo(faker.number.int({ min: 1, max: 100 }))
          : null,
      viewCount:
        status === 'published' || status === 'hidden' || status === 'expired'
          ? faker.number.int({ min: 5, max: 9_000 })
          : 0,
      deletedAt: null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 260 })),
      updatedAt: dateAgo(faker.number.int({ min: 0, max: 20 })),
    });
  });

  rows.push(...buildTenantListingRows(auth, packages));

  await insertRows(Listing, rows);
  const dbRows = await sequelize.query<{
    id: number;
    userId: number;
    roomId: number | null;
    tier: string;
    status: string;
    packageId: number | null;
  }>(
    'SELECT id, userId, roomId, tier, status, packageId FROM listings ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );

  return dbRows.map((row) => Number(row.id));
};

const seedListingRelations = async (
  auth: AuthSeedResult,
  property: PropertySeedResult,
  listingIds: number[],
  listingMedia: number[],
): Promise<void> => {
  const amenityIds = await sequelize.query<{ id: number }>(
    'SELECT id FROM amenities ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  ).then((rows) => rows.map((row) => Number(row.id)));

  const imageRows: Array<Record<string, unknown>> = [];
  const amenityRows: Array<Record<string, unknown>> = [];

  listingIds.forEach((listingId, index) => {
    if (listingMedia.length > 0) {
      const count = faker.number.int({ min: 2, max: 4 });
      for (let slot = 0; slot < count; slot += 1) {
        imageRows.push({
          listingId,
          mediaId: listingMedia[(index * 3 + slot) % listingMedia.length],
          isPrimary: slot === 0,
          sortOrder: slot,
        });
      }
    }

    if (amenityIds.length > 0) {
      const count = faker.number.int({ min: 2, max: 5 });
      const chosen = new Set<number>();
      while (chosen.size < count && chosen.size < amenityIds.length) {
        chosen.add(pick(amenityIds));
      }
      for (const amenityId of chosen) {
        amenityRows.push({ listingId, amenityId });
      }
    }
  });

  await insertRows(ListingImage, imageRows);
  await insertRows(ListingAmenity, amenityRows);

  const favoriteRows: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();
  for (const tenant of auth.tenants) {
    const count = faker.number.int({ min: 0, max: 5 });
    for (let index = 0; index < count && listingIds.length > 0; index += 1) {
      const listingId = pick(listingIds);
      const key = `${tenant.id}:${listingId}`;
      if (!seen.has(key)) {
        seen.add(key);
        favoriteRows.push({
          userId: tenant.id,
          listingId,
          createdAt: dateAgo(faker.number.int({ min: 1, max: 200 })),
        });
      }
    }
  }

  await insertRows(ListingFavorite, favoriteRows);

  void property;
};

const seedListingOrders = async (packages: PackageRef[]): Promise<number> => {
  const rows = await sequelize.query<{
    id: number;
    userId: number;
    tier: string;
    status: string;
    packageId: number | null;
  }>(
    'SELECT id, userId, tier, status, packageId FROM listings WHERE packageId IS NOT NULL ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );
  const packageById = new Map(packages.map((pkg) => [pkg.id, pkg]));
  const orderRows: Array<Record<string, unknown>> = [];

  rows.forEach((listing, index) => {
    const pkg = listing.packageId === null ? undefined : packageById.get(Number(listing.packageId));
    if (pkg === undefined) {
      return;
    }
    const amount = new Decimal(pkg.price);
    const vatPercent = new Decimal(10);
    const vatAmount = amount.times(vatPercent).div(100);
    const totalAmount = amount.plus(vatAmount);
    const status = ORDER_STATUSES[index % ORDER_STATUSES.length] ?? 'pending';
    const orderType = ORDER_TYPES[index % ORDER_TYPES.length] ?? 'new';
    const paid = status === 'success';
    const listingId = Number(listing.id);

    orderRows.push({
      orderCode: `LOD${String(listingId).padStart(8, '0')}`,
      listingId,
      userId: Number(listing.userId),
      packageId: pkg.id,
      tier: pkg.tier,
      durationDays: pkg.durationDays,
      orderType,
      boostDays: orderType === 'boost' ? 7 : null,
      amount: amount.toFixed(2),
      vatPercent: vatPercent.toFixed(2),
      vatAmount: vatAmount.toFixed(2),
      totalAmount: totalAmount.toFixed(2),
      status,
      provider: 'vnpay',
      idempotencyKey: `seed-listing-order-${listingId}`,
      gatewayTxnId: paid ? `VNP${String(listingId).padStart(10, '0')}` : null,
      paidAt: paid ? dateAgo(faker.number.int({ min: 1, max: 40 })) : null,
      expiresAt: status === 'pending' ? dateAhead(faker.number.int({ min: 1, max: 3 })) : null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 90 })),
      updatedAt: dateAgo(1),
    });
  });

  await insertRows(ListingOrder, orderRows);
  return orderRows.length;
};

const seedWebhookEvents = async (): Promise<number> => {
  const rows: Array<Record<string, unknown>> = [];
  for (let index = 0; index < 90; index += 1) {
    const status = WEBHOOK_STATUSES[index % WEBHOOK_STATUSES.length] ?? 'received';
    const processed = status === 'processed';
    rows.push({
      provider: 'vnpay',
      eventId: `EVT-${String(index).padStart(6, '0')}`,
      txnRef: index % 4 === 0 ? null : `LOD${String(index).padStart(8, '0')}`,
      status,
      attempts: status === 'failed' ? faker.number.int({ min: 1, max: 5 }) : processed ? 1 : 0,
      lastError: status === 'failed' ? 'Chữ ký không hợp lệ hoặc cổng không phản hồi' : null,
      payload:
        status === 'failed'
          ? { vnp_ResponseCode: '99', vnp_TransactionNo: String(index) }
          : { vnp_ResponseCode: '00', vnp_TransactionNo: String(index) },
      receivedAt: dateAgo(faker.number.int({ min: 0, max: 30 })),
      processedAt: processed ? dateAgo(faker.number.int({ min: 0, max: 20 })) : null,
      updatedAt: dateAgo(1),
    });
  }

  await insertRows(PaymentWebhookEvent, rows);
  return rows.length;
};

const seedSubscriptions = async (
  property: PropertySeedResult,
): Promise<{ invoices: number; payments: number }> => {
  const roomCountByHouse = new Map<number, number>();
  for (const room of property.rooms) {
    roomCountByHouse.set(room.houseId, (roomCountByHouse.get(room.houseId) ?? 0) + 1);
  }

  const subRows: Array<Record<string, unknown>> = [];
  property.houses.forEach((house, index) => {
    const roomCount = roomCountByHouse.get(house.id) ?? 1;
    const pricePerRoom = new Decimal(money(15_000, 30_000, 5_000));
    const monthlyAmount = pricePerRoom.times(roomCount);
    const status = SUBSCRIPTION_STATUSES[index % SUBSCRIPTION_STATUSES.length] ?? 'active';
    const start = monthStart(0);
    const end = monthEnd(0);

    subRows.push({
      houseId: house.id,
      landlordId: house.landlordId,
      pricePerRoom: pricePerRoom.toFixed(2),
      roomCount,
      monthlyAmount: monthlyAmount.toFixed(2),
      status,
      currentPeriodStart: dateOnly(start),
      currentPeriodEnd: dateOnly(end),
      nextDueDate: dateOnly(
        status === 'locked' || status === 'canceled'
          ? dateAgo(faker.number.int({ min: 1, max: 20 }))
          : dateAhead(faker.number.int({ min: 1, max: 15 })),
      ),
      warnDaysBefore: 3,
      graceDays: 7,
      lockedAt: status === 'locked' ? dateAgo(faker.number.int({ min: 1, max: 20 })) : null,
      createdAt: dateAgo(faker.number.int({ min: 60, max: 400 })),
      updatedAt: dateAgo(1),
    });
  });

  await insertRows(LandlordSubscription, subRows);
  const subs = await sequelize.query<{
    id: number;
    houseId: number;
    landlordId: number;
    roomCount: number;
    monthlyAmount: string;
  }>(
    'SELECT id, houseId, landlordId, roomCount, monthlyAmount FROM landlord_subscriptions ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );

  const invoiceRows: Array<Record<string, unknown>> = [];
  for (const [subIndex, sub] of subs.entries()) {
    const amount = new Decimal(sub.monthlyAmount);
    for (let offset = 2; offset >= 0; offset -= 1) {
      const start = monthStart(offset);
      const end = monthEnd(offset);
      const status =
        offset === 0
          ? INVOICE_STATUSES[subIndex % INVOICE_STATUSES.length] ?? 'pending'
          : INVOICE_STATUSES[(subIndex + offset) % INVOICE_STATUSES.length] ?? 'paid';
      const vatPercent = new Decimal(10);
      const vatAmount = amount.times(vatPercent).div(100);
      const totalAmount = amount.plus(vatAmount);
      invoiceRows.push({
        subscriptionId: Number(sub.id),
        periodStart: dateOnly(start),
        periodEnd: dateOnly(end),
        roomCount: Number(sub.roomCount),
        pricePerRoom: new Decimal(sub.monthlyAmount).div(Number(sub.roomCount) || 1).toFixed(2),
        amount: amount.toFixed(2),
        vatPercent: vatPercent.toFixed(2),
        vatAmount: vatAmount.toFixed(2),
        totalAmount: totalAmount.toFixed(2),
        status,
        dueDate: dateOnly(new Date(start.getTime() + 10 * 24 * 60 * 60 * 1000)),
        paidAt: status === 'paid' ? dateAgo(faker.number.int({ min: 1, max: 30 })) : null,
        createdAt: start,
        updatedAt: dateAgo(1),
      });

      if (subIndex === 0 && offset === 1) {
        invoiceRows.push({
          subscriptionId: Number(sub.id),
          kind: 'adjustment',
          periodStart: dateOnly(start),
          periodEnd: dateOnly(end),
          roomCount: Number(sub.roomCount),
          pricePerRoom: new Decimal(sub.monthlyAmount).div(Number(sub.roomCount) || 1).toFixed(2),
          amount: amount.toFixed(2),
          vatPercent: vatPercent.toFixed(2),
          vatAmount: vatAmount.toFixed(2),
          totalAmount: totalAmount.toFixed(2),
          status: 'paid',
          dueDate: dateOnly(new Date(start.getTime() + 10 * 24 * 60 * 60 * 1000)),
          paidAt: dateAgo(faker.number.int({ min: 1, max: 30 })),
          createdAt: start,
          updatedAt: dateAgo(1),
        });
      }
    }
  }

  await insertRows(SubscriptionInvoice, invoiceRows);
  const invoices = await sequelize.query<{
    id: number;
    subscriptionId: number;
    totalAmount: string;
    status: string;
  }>(
    'SELECT id, subscriptionId, totalAmount, status FROM subscription_invoices ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );

  const subById = new Map(subs.map((sub) => [Number(sub.id), sub]));
  const itemRows: Array<Record<string, unknown>> = [];
  const paymentRows: Array<Record<string, unknown>> = [];

  for (const [index, invoice] of invoices.entries()) {
    const sub = subById.get(Number(invoice.subscriptionId));
    if (sub === undefined) {
      continue;
    }

    itemRows.push({
      invoiceId: Number(invoice.id),
      houseId: Number(sub.houseId),
      roomCount: Number(sub.roomCount),
      amount: invoice.totalAmount,
    });

    const status =
      invoice.status === 'paid'
        ? 'success'
        : invoice.status === 'overdue'
          ? 'failed'
          : invoice.status === 'canceled'
            ? 'canceled'
            : 'pending';
    const paid = status === 'success';
    paymentRows.push({
      paymentCode: `SUBP${String(invoice.id).padStart(8, '0')}`,
      invoiceId: Number(invoice.id),
      subscriptionId: Number(invoice.subscriptionId),
      landlordId: Number(sub.landlordId),
      amount: invoice.totalAmount,
      status,
      provider: 'vnpay',
      idempotencyKey: `seed-sub-payment-${invoice.id}`,
      gatewayTxnId: paid ? `SUBG${String(invoice.id).padStart(10, '0')}` : null,
      paidAt: paid ? dateAgo(faker.number.int({ min: 1, max: 25 })) : null,
      expiresAt: status === 'pending' ? dateAhead(faker.number.int({ min: 1, max: 5 })) : null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 60 })),
      updatedAt: dateAgo(1),
    });

    void index;
  }

  await insertRows(SubscriptionInvoiceItem, itemRows);
  await insertRows(SubscriptionPayment, paymentRows);

  return { invoices: invoices.length, payments: paymentRows.length };
};

const seedListingReports = async (
  auth: AuthSeedResult,
  listingIds: number[],
): Promise<void> => {
  const reasons = ['fraud', 'wrong_info', 'inappropriate', 'spam', 'other'] as const;
  const statuses = ['open', 'reviewing', 'resolved', 'dismissed'] as const;
  const rows: Array<Record<string, unknown>> = [];

  for (let index = 0; index < 24 && listingIds.length > 0; index += 1) {
    const listingId = listingIds[(index * 7) % listingIds.length];
    const reporter = auth.tenants[index % auth.tenants.length];
    if (listingId === undefined || reporter === undefined) {
      continue;
    }
    const status = statuses[index % statuses.length] ?? 'open';
    const handled = status === 'resolved' || status === 'dismissed';
    rows.push({
      reporterId: reporter.id,
      targetType: 'listing',
      targetId: listingId,
      reason: reasons[index % reasons.length],
      description: faker.lorem.sentence(),
      status,
      handledBy: handled ? auth.admins[0]?.id ?? null : null,
      handledAt: handled ? dateAgo(faker.number.int({ min: 1, max: 20 })) : null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 60 })),
    });
  }

  await insertRows(Report, rows);
};

export const seedListingData = async (
  auth: AuthSeedResult,
  property: PropertySeedResult,
): Promise<ListingSeedResult> => {
  const packages = await seedPackages();
  const listingMedia = await seedListingMedia(auth);
  const listingIds = await seedListings(auth, property, packages);
  await seedListingRelations(auth, property, listingIds, listingMedia);
  const listingOrders = await seedListingOrders(packages);
  await seedWebhookEvents();
  const subscription = await seedSubscriptions(property);
  await seedListingReports(auth, listingIds);

  return {
    listings: listingIds.length,
    listingOrders,
    subscriptions: property.houses.length,
    subscriptionInvoices: subscription.invoices,
    subscriptionPayments: subscription.payments,
  };
};
