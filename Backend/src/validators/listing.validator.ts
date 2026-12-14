import { z } from 'zod';
import {
  LISTING_CATEGORIES,
  LISTING_ORDER_STATUSES,
  LISTING_ORDER_TYPES,
  LISTING_STATUSES,
  LISTING_TIERS,
} from '../models/listing.models';

const moneySchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, 'Số tiền không hợp lệ.');

const decimalSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, 'Giá trị không hợp lệ.');

const idArraySchema = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const raw = Array.isArray(value) ? value : String(value).split(',');

  return raw.map((item) => Number(String(item).trim()));
}, z.array(z.number().int().positive()).max(30).optional());

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?\d{9,15}$/, 'Số điện thoại không hợp lệ.');

export const listingIdParamSchema = z.object({
  listingId: z.coerce.number().int().positive(),
});

export const listingSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(280),
});

export const listingPackageIdParamSchema = z.object({
  packageId: z.coerce.number().int().positive(),
});

export const createListingSchema = z
  .object({
    category: z.enum(LISTING_CATEGORIES),
    title: z.string().trim().min(10, 'Tiêu đề phải có ít nhất 10 ký tự.').max(255),
    description: z
      .string()
      .trim()
      .min(20, 'Mô tả phải có ít nhất 20 ký tự.')
      .max(20000, 'Mô tả quá dài.'),
    price: moneySchema,
    depositAmount: moneySchema.optional(),
    area: decimalSchema.refine((value) => Number(value) > 0, 'Diện tích phải lớn hơn 0.'),
    address: z.string().trim().min(3).max(255),
    provinceName: z.string().trim().min(1).max(100),
    districtName: z.string().trim().max(100).optional(),
    wardName: z.string().trim().max(100).optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    contactName: z.string().trim().min(2).max(100),
    contactPhone: phoneSchema,
    houseId: z.coerce.number().int().positive().optional(),
    roomId: z.coerce.number().int().positive().optional(),
    amenities: idArraySchema,
    mediaIds: idArraySchema,
  })
  .superRefine((value, context) => {
    if (value.roomId !== undefined && value.houseId === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['houseId'],
        message: 'Tin gắn với phòng phải kèm theo nhà.',
      });
    }

    if (
      value.latitude !== undefined &&
      value.longitude === undefined
    ) {
      context.addIssue({
        code: 'custom',
        path: ['longitude'],
        message: 'Cần nhập đủ kinh độ và vĩ độ.',
      });
    }
  });

export const updateListingSchema = z.object({
  category: z.enum(LISTING_CATEGORIES).optional(),
  title: z.string().trim().min(10).max(255).optional(),
  description: z.string().trim().min(20).max(20000).optional(),
  price: moneySchema.optional(),
  depositAmount: moneySchema.nullable().optional(),
  area: decimalSchema.nullable().optional(),
  address: z.string().trim().min(3).max(255).optional(),
  provinceName: z.string().trim().min(1).max(100).optional(),
  districtName: z.string().trim().max(100).nullable().optional(),
  wardName: z.string().trim().max(100).nullable().optional(),
  latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
  contactName: z.string().trim().min(2).max(100).optional(),
  contactPhone: phoneSchema.optional(),
  amenities: idArraySchema,
  mediaIds: idArraySchema,
});

export const listMyListingsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(LISTING_STATUSES).optional(),
  category: z.enum(LISTING_CATEGORIES).optional(),
  search: z.string().trim().max(200).optional(),
});

export const listAdminListingsQuerySchema = listMyListingsQuerySchema.extend({
  userId: z.coerce.number().int().positive().optional(),
});

export const publicListingSearchQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    q: z.string().trim().max(200).optional(),
    category: z.enum(LISTING_CATEGORIES).optional(),
    provinceName: z.string().trim().max(100).optional(),
    wardName: z.string().trim().max(100).optional(),
    minPrice: moneySchema.optional(),
    maxPrice: moneySchema.optional(),
    minArea: decimalSchema.optional(),
    maxArea: decimalSchema.optional(),
    amenities: idArraySchema,
    tier: z.enum(LISTING_TIERS).optional(),
    excludeExpired: z.coerce.boolean().optional(),
    sort: z.enum(['newest', 'price_asc', 'price_desc', 'vip']).default('newest'),
  })
  .superRefine((value, context) => {
    if (
      value.minPrice !== undefined &&
      value.maxPrice !== undefined &&
      Number(value.minPrice) > Number(value.maxPrice)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['minPrice'],
        message: 'Giá tối thiểu không được lớn hơn giá tối đa.',
      });
    }

    if (
      value.minArea !== undefined &&
      value.maxArea !== undefined &&
      Number(value.minArea) > Number(value.maxArea)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['minArea'],
        message: 'Diện tích tối thiểu không được lớn hơn diện tích tối đa.',
      });
    }
  });

export const similarListingsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(9),
});

export const createListingOrderSchema = z.object({
  packageId: z.coerce.number().int().positive(),
  type: z.enum(['new', 'renew', 'boost']).default('new'),
});

export const listListingPackagesQuerySchema = z.object({
  category: z.enum(LISTING_CATEGORIES).optional(),
});

export const rejectListingSchema = z.object({
  reason: z.string().trim().min(3, 'Vui lòng nhập lý do từ chối.').max(500),
});

export const hideListingSchema = z.object({
  hidden: z.boolean(),
});

export const adminHideListingSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const listAdminOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(LISTING_ORDER_STATUSES).optional(),
  orderType: z.enum(LISTING_ORDER_TYPES).optional(),
  listingId: z.coerce.number().int().positive().optional(),
  userId: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(200).optional(),
});

export const updateBoostPriceSchema = z.object({
  price: moneySchema,
  durationDays: z.coerce.number().int().min(1).max(365).optional(),
  isActive: z.boolean().optional(),
});

export const attachListingImagesSchema = z.object({
  mediaIds: z.array(z.number().int().positive()).min(1).max(12),
  primaryMediaId: z.number().int().positive().optional(),
});

export const updateListingPackageSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  tier: z.enum(LISTING_TIERS).optional(),
  category: z.enum(LISTING_CATEGORIES).nullable().optional(),
  durationDays: z.coerce.number().int().min(1).max(365).optional(),
  price: moneySchema.optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
});

export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type ListMyListingsQuery = z.infer<typeof listMyListingsQuerySchema>;
export type ListAdminListingsQuery = z.infer<typeof listAdminListingsQuerySchema>;
export type PublicListingSearchQuery = z.infer<typeof publicListingSearchQuerySchema>;
export type SimilarListingsQuery = z.infer<typeof similarListingsQuerySchema>;
export type UpdateListingPackageInput = z.infer<typeof updateListingPackageSchema>;
export type ListAdminOrdersQuery = z.infer<typeof listAdminOrdersQuerySchema>;
export type UpdateBoostPriceInput = z.infer<typeof updateBoostPriceSchema>;
