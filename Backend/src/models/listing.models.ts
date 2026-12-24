import { DataTypes } from 'sequelize';
import {
  defineModel,
  type CreatedAtOnly,
  type CreationOf,
  type SoftDeletable,
  type Timestamps,
} from './types';

export const LISTING_CATEGORIES = [
  'phong_tro',
  'o_ghep',
  'nha_nguyen_can',
  'can_ho_chung_cu',
  'can_ho_mini',
  'can_ho_dich_vu',
] as const;
export type ListingCategory = (typeof LISTING_CATEGORIES)[number];

export const LISTING_STATUSES = [
  'draft',
  'pending_payment',
  'pending_review',
  'published',
  'rejected',
  'expired',
  'hidden',
  'canceled',
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const LISTING_TIERS = ['normal', 'vip'] as const;
export type ListingTier = (typeof LISTING_TIERS)[number];

export const LISTING_ORDER_STATUSES = ['pending', 'success', 'failed', 'canceled'] as const;
export type ListingOrderStatus = (typeof LISTING_ORDER_STATUSES)[number];

export const LISTING_ORDER_TYPES = ['new', 'renew', 'boost'] as const;
export type ListingOrderType = (typeof LISTING_ORDER_TYPES)[number];

export const PLATFORM_PAYMENT_PROVIDERS = ['vnpay'] as const;
export type PlatformPaymentProvider = (typeof PLATFORM_PAYMENT_PROVIDERS)[number];

export const WEBHOOK_EVENT_STATUSES = ['received', 'processed', 'failed'] as const;
export type WebhookEventStatus = (typeof WEBHOOK_EVENT_STATUSES)[number];

export const SUBSCRIPTION_STATUSES = ['active', 'warning', 'locked', 'canceled'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const SUBSCRIPTION_INVOICE_STATUSES = ['pending', 'paid', 'overdue', 'canceled'] as const;
export type SubscriptionInvoiceStatus = (typeof SUBSCRIPTION_INVOICE_STATUSES)[number];

export const SUBSCRIPTION_INVOICE_KINDS = ['regular', 'adjustment'] as const;
export type SubscriptionInvoiceKind = (typeof SUBSCRIPTION_INVOICE_KINDS)[number];

export const SUBSCRIPTION_PAYMENT_STATUSES = ['pending', 'success', 'failed', 'canceled'] as const;
export type SubscriptionPaymentStatus = (typeof SUBSCRIPTION_PAYMENT_STATUSES)[number];

export interface ListingPackageAttributes extends Timestamps {
  id: number;
  code: string;
  name: string;
  tier: ListingTier;
  category: ListingCategory | null;
  durationDays: number;
  price: string;
  isActive: boolean;
  sortOrder: number;
}

export type ListingPackageCreationAttributes = CreationOf<
  ListingPackageAttributes,
  'id' | 'tier' | 'isActive' | 'sortOrder' | 'createdAt' | 'updatedAt'
>;

export const ListingPackage = defineModel<
  ListingPackageAttributes,
  ListingPackageCreationAttributes
>(
  'ListingPackage',
  'listing_packages',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(100), allowNull: false },
    tier: {
      type: DataTypes.ENUM(...LISTING_TIERS),
      allowNull: false,
      defaultValue: 'normal',
    },
    category: { type: DataTypes.ENUM(...LISTING_CATEGORIES), allowNull: true },
    durationDays: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
    price: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    sortOrder: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 0 },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface ListingBoostPriceAttributes {
  packageId: number;
  price: string;
  durationDays: number;
  isActive: boolean;
  updatedAt: Date;
}

export type ListingBoostPriceCreationAttributes = CreationOf<
  ListingBoostPriceAttributes,
  'durationDays' | 'isActive' | 'updatedAt'
>;

export const ListingBoostPrice = defineModel<
  ListingBoostPriceAttributes,
  ListingBoostPriceCreationAttributes
>(
  'ListingBoostPrice',
  'listing_boost_prices',
  {
    packageId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    price: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    durationDays: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 7 },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { createdAt: false },
);

export interface ListingAttributes extends Timestamps, SoftDeletable {
  id: number;
  userId: number;
  houseId: number | null;
  roomId: number | null;
  category: ListingCategory;
  title: string;
  slug: string;
  description: string;
  price: string;
  depositAmount: string | null;
  area: string | null;
  address: string;
  provinceName: string;
  districtName: string | null;
  wardName: string | null;
  latitude: string | null;
  longitude: string | null;
  contactName: string;
  contactPhone: string;
  status: ListingStatus;
  tier: ListingTier;
  packageId: number | null;
  publishedAt: Date | null;
  expiresAt: Date | null;
  boostUntil: Date | null;
  rejectReason: string | null;
  hiddenByAdmin: boolean;
  hiddenReason: string | null;
  reviewedBy: number | null;
  reviewedAt: Date | null;
  viewCount: number;
}

export type ListingCreationAttributes = CreationOf<
  ListingAttributes,
  | 'id'
  | 'houseId'
  | 'roomId'
  | 'depositAmount'
  | 'area'
  | 'districtName'
  | 'wardName'
  | 'latitude'
  | 'longitude'
  | 'status'
  | 'tier'
  | 'packageId'
  | 'publishedAt'
  | 'expiresAt'
  | 'boostUntil'
  | 'rejectReason'
  | 'hiddenByAdmin'
  | 'hiddenReason'
  | 'reviewedBy'
  | 'reviewedAt'
  | 'viewCount'
  | 'createdAt'
  | 'updatedAt'
>;

export const Listing = defineModel<ListingAttributes, ListingCreationAttributes>(
  'Listing',
  'listings',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    houseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    roomId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    category: { type: DataTypes.ENUM(...LISTING_CATEGORIES), allowNull: false },
    title: { type: DataTypes.STRING(255), allowNull: false },
    slug: { type: DataTypes.STRING(280), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false },
    price: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    depositAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    area: { type: DataTypes.DECIMAL(7, 2), allowNull: true },
    address: { type: DataTypes.STRING(255), allowNull: false },
    provinceName: { type: DataTypes.STRING(100), allowNull: false },
    districtName: { type: DataTypes.STRING(100), allowNull: true },
    wardName: { type: DataTypes.STRING(100), allowNull: true },
    latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    contactName: { type: DataTypes.STRING(100), allowNull: false },
    contactPhone: { type: DataTypes.STRING(20), allowNull: false },
    status: {
      type: DataTypes.ENUM(...LISTING_STATUSES),
      allowNull: false,
      defaultValue: 'draft',
    },
    tier: {
      type: DataTypes.ENUM(...LISTING_TIERS),
      allowNull: false,
      defaultValue: 'normal',
    },
    packageId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    publishedAt: { type: DataTypes.DATE, allowNull: true },
    expiresAt: { type: DataTypes.DATE, allowNull: true },
    boostUntil: { type: DataTypes.DATE, allowNull: true },
    rejectReason: { type: DataTypes.STRING(500), allowNull: true },
    hiddenByAdmin: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    hiddenReason: { type: DataTypes.STRING(500), allowNull: true },
    reviewedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    reviewedAt: { type: DataTypes.DATE, allowNull: true },
    viewCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { paranoid: true },
);

export interface ListingImageAttributes {
  id: number;
  listingId: number;
  mediaId: number;
  isPrimary: boolean;
  sortOrder: number;
}

export type ListingImageCreationAttributes = CreationOf<
  ListingImageAttributes,
  'id' | 'isPrimary' | 'sortOrder'
>;

export const ListingImage = defineModel<ListingImageAttributes, ListingImageCreationAttributes>(
  'ListingImage',
  'listing_images',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    listingId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    mediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    isPrimary: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    sortOrder: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 0 },
  },
  { timestamps: false },
);

export interface ListingAmenityAttributes {
  listingId: number;
  amenityId: number;
}

export type ListingAmenityCreationAttributes = ListingAmenityAttributes;

export const ListingAmenity = defineModel<
  ListingAmenityAttributes,
  ListingAmenityCreationAttributes
>(
  'ListingAmenity',
  'listing_amenities',
  {
    listingId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    amenityId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
  },
  { timestamps: false },
);

export interface ListingFavoriteAttributes extends CreatedAtOnly {
  userId: number;
  listingId: number;
}

export type ListingFavoriteCreationAttributes = CreationOf<ListingFavoriteAttributes, 'createdAt'>;

export const ListingFavorite = defineModel<
  ListingFavoriteAttributes,
  ListingFavoriteCreationAttributes
>(
  'ListingFavorite',
  'listing_favorites',
  {
    userId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    listingId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface ListingOrderAttributes extends Timestamps {
  id: number;
  orderCode: string;
  listingId: number;
  userId: number;
  packageId: number;
  tier: ListingTier;
  durationDays: number;
  orderType: ListingOrderType;
  boostDays: number | null;
  amount: string;
  vatPercent: string;
  vatAmount: string;
  totalAmount: string;
  status: ListingOrderStatus;
  provider: PlatformPaymentProvider;
  idempotencyKey: string;
  gatewayTxnId: string | null;
  paidAt: Date | null;
  expiresAt: Date | null;
  overpaidAt: Date | null;
  overpaidReason: string | null;
}

export type ListingOrderCreationAttributes = CreationOf<
  ListingOrderAttributes,
  | 'id'
  | 'orderType'
  | 'boostDays'
  | 'status'
  | 'provider'
  | 'gatewayTxnId'
  | 'paidAt'
  | 'expiresAt'
  | 'overpaidAt'
  | 'overpaidReason'
  | 'createdAt'
  | 'updatedAt'
>;

export const ListingOrder = defineModel<ListingOrderAttributes, ListingOrderCreationAttributes>(
  'ListingOrder',
  'listing_orders',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    orderCode: { type: DataTypes.STRING(40), allowNull: false, unique: true },
    listingId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    packageId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    tier: { type: DataTypes.ENUM(...LISTING_TIERS), allowNull: false },
    durationDays: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
    orderType: {
      type: DataTypes.ENUM(...LISTING_ORDER_TYPES),
      allowNull: false,
      defaultValue: 'new',
    },
    boostDays: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: true },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    vatPercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
    vatAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    totalAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    status: {
      type: DataTypes.ENUM(...LISTING_ORDER_STATUSES),
      allowNull: false,
      defaultValue: 'pending',
    },
    provider: {
      type: DataTypes.ENUM(...PLATFORM_PAYMENT_PROVIDERS),
      allowNull: false,
      defaultValue: 'vnpay',
    },
    idempotencyKey: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    gatewayTxnId: { type: DataTypes.STRING(100), allowNull: true },
    paidAt: { type: DataTypes.DATE, allowNull: true },
    expiresAt: { type: DataTypes.DATE, allowNull: true },
    overpaidAt: { type: DataTypes.DATE, allowNull: true },
    overpaidReason: { type: DataTypes.STRING(100), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface PaymentWebhookEventAttributes {
  id: number;
  provider: PlatformPaymentProvider;
  eventId: string;
  txnRef: string | null;
  status: WebhookEventStatus;
  attempts: number;
  lastError: string | null;
  payload: unknown;
  receivedAt: Date;
  processedAt: Date | null;
  updatedAt: Date;
}

export type PaymentWebhookEventCreationAttributes = CreationOf<
  PaymentWebhookEventAttributes,
  'id' | 'status' | 'attempts' | 'lastError' | 'payload' | 'receivedAt' | 'processedAt' | 'updatedAt'
>;

export const PaymentWebhookEvent = defineModel<
  PaymentWebhookEventAttributes,
  PaymentWebhookEventCreationAttributes
>(
  'PaymentWebhookEvent',
  'payment_webhook_events',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    provider: { type: DataTypes.ENUM(...PLATFORM_PAYMENT_PROVIDERS), allowNull: false },
    eventId: { type: DataTypes.STRING(150), allowNull: false },
    txnRef: { type: DataTypes.STRING(100), allowNull: true },
    status: {
      type: DataTypes.ENUM(...WEBHOOK_EVENT_STATUSES),
      allowNull: false,
      defaultValue: 'received',
    },
    attempts: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 0 },
    lastError: { type: DataTypes.STRING(500), allowNull: true },
    payload: { type: DataTypes.JSON, allowNull: true },
    receivedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    processedAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { createdAt: false },
);

export interface LandlordSubscriptionAttributes extends Timestamps {
  id: number;
  houseId: number;
  landlordId: number;
  pricePerRoom: string;
  roomCount: number;
  monthlyAmount: string;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  nextDueDate: string;
  warnDaysBefore: number;
  graceDays: number;
  lockedAt: Date | null;
}

export type LandlordSubscriptionCreationAttributes = CreationOf<
  LandlordSubscriptionAttributes,
  | 'id'
  | 'status'
  | 'warnDaysBefore'
  | 'graceDays'
  | 'lockedAt'
  | 'createdAt'
  | 'updatedAt'
>;

export const LandlordSubscription = defineModel<
  LandlordSubscriptionAttributes,
  LandlordSubscriptionCreationAttributes
>(
  'LandlordSubscription',
  'landlord_subscriptions',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    houseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
    landlordId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    pricePerRoom: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    roomCount: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
    monthlyAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    status: {
      type: DataTypes.ENUM(...SUBSCRIPTION_STATUSES),
      allowNull: false,
      defaultValue: 'active',
    },
    currentPeriodStart: { type: DataTypes.DATEONLY, allowNull: false },
    currentPeriodEnd: { type: DataTypes.DATEONLY, allowNull: false },
    nextDueDate: { type: DataTypes.DATEONLY, allowNull: false },
    warnDaysBefore: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 3 },
    graceDays: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 7 },
    lockedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface SubscriptionInvoiceAttributes extends Timestamps {
  id: number;
  subscriptionId: number;
  kind: SubscriptionInvoiceKind;
  periodStart: string;
  periodEnd: string;
  roomCount: number;
  pricePerRoom: string;
  amount: string;
  vatPercent: string;
  vatAmount: string;
  totalAmount: string;
  status: SubscriptionInvoiceStatus;
  dueDate: string;
  paidAt: Date | null;
}

export type SubscriptionInvoiceCreationAttributes = CreationOf<
  SubscriptionInvoiceAttributes,
  'id' | 'kind' | 'vatPercent' | 'vatAmount' | 'totalAmount' | 'status' | 'paidAt' | 'createdAt' | 'updatedAt'
>;

export const SubscriptionInvoice = defineModel<
  SubscriptionInvoiceAttributes,
  SubscriptionInvoiceCreationAttributes
>(
  'SubscriptionInvoice',
  'subscription_invoices',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    subscriptionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    kind: {
      type: DataTypes.ENUM(...SUBSCRIPTION_INVOICE_KINDS),
      allowNull: false,
      defaultValue: 'regular',
    },
    periodStart: { type: DataTypes.DATEONLY, allowNull: false },
    periodEnd: { type: DataTypes.DATEONLY, allowNull: false },
    roomCount: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
    pricePerRoom: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    vatPercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
    vatAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    totalAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    status: {
      type: DataTypes.ENUM(...SUBSCRIPTION_INVOICE_STATUSES),
      allowNull: false,
      defaultValue: 'pending',
    },
    dueDate: { type: DataTypes.DATEONLY, allowNull: false },
    paidAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface SubscriptionInvoiceItemAttributes {
  id: number;
  invoiceId: number;
  houseId: number;
  roomCount: number;
  amount: string;
}

export type SubscriptionInvoiceItemCreationAttributes = CreationOf<
  SubscriptionInvoiceItemAttributes,
  'id'
>;

export const SubscriptionInvoiceItem = defineModel<
  SubscriptionInvoiceItemAttributes,
  SubscriptionInvoiceItemCreationAttributes
>(
  'SubscriptionInvoiceItem',
  'subscription_invoice_items',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    invoiceId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    houseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    roomCount: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
  },
  { timestamps: false },
);

export interface SubscriptionPaymentAttributes extends Timestamps {
  id: number;
  paymentCode: string;
  invoiceId: number;
  subscriptionId: number;
  landlordId: number;
  amount: string;
  status: SubscriptionPaymentStatus;
  provider: PlatformPaymentProvider;
  idempotencyKey: string;
  gatewayTxnId: string | null;
  paidAt: Date | null;
  expiresAt: Date | null;
  overpaidAt: Date | null;
  overpaidReason: string | null;
}

export type SubscriptionPaymentCreationAttributes = CreationOf<
  SubscriptionPaymentAttributes,
  | 'id'
  | 'status'
  | 'provider'
  | 'gatewayTxnId'
  | 'paidAt'
  | 'expiresAt'
  | 'overpaidAt'
  | 'overpaidReason'
  | 'createdAt'
  | 'updatedAt'
>;

export const SubscriptionPayment = defineModel<
  SubscriptionPaymentAttributes,
  SubscriptionPaymentCreationAttributes
>('SubscriptionPayment', 'subscription_payments', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  paymentCode: { type: DataTypes.STRING(40), allowNull: false, unique: true },
  invoiceId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  subscriptionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  landlordId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
  status: {
    type: DataTypes.ENUM(...SUBSCRIPTION_PAYMENT_STATUSES),
    allowNull: false,
    defaultValue: 'pending',
  },
  provider: {
    type: DataTypes.ENUM(...PLATFORM_PAYMENT_PROVIDERS),
    allowNull: false,
    defaultValue: 'vnpay',
  },
  idempotencyKey: { type: DataTypes.STRING(64), allowNull: false, unique: true },
  gatewayTxnId: { type: DataTypes.STRING(100), allowNull: true },
  paidAt: { type: DataTypes.DATE, allowNull: true },
  expiresAt: { type: DataTypes.DATE, allowNull: true },
  overpaidAt: { type: DataTypes.DATE, allowNull: true },
  overpaidReason: { type: DataTypes.STRING(100), allowNull: true },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
});
