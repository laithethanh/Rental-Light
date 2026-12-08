import { z } from 'zod';
import { HOUSE_LISTING_STATUSES, ROOM_STATUSES, SERVICE_CALC_TYPES, ASSET_CONDITION_STATUSES } from '../models';
import { phoneSchema } from './common.validator';

const positiveId = z.coerce.number().int().positive();
const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
};
const money = z.string().trim().regex(/^\d{1,13}(?:\.\d{1,2})?$/, 'Số tiền không hợp lệ.');
const area = z.string().trim().regex(/^\d{1,4}(?:\.\d{1,2})?$/, 'Diện tích không hợp lệ.')
  .refine((value) => Number(value) > 0, 'Diện tích phải lớn hơn 0.');

export const houseIdParamSchema = z.object({ houseId: positiveId });
export const houseImageParamSchema = z.object({ houseId: positiveId, imageId: positiveId });
export const roomIdParamSchema = z.object({ roomId: positiveId });
export const roomAssetParamSchema = z.object({ roomId: positiveId, assetId: positiveId });
export const roomImageParamSchema = z.object({ roomId: positiveId, imageId: positiveId });
export const serviceIdParamSchema = z.object({ serviceId: positiveId });
export const roomServiceParamSchema = z.object({ roomId: positiveId, serviceId: positiveId });

export const listHousesQuerySchema = z.object({
  ...pageQuery,
  listingStatus: z.enum(HOUSE_LISTING_STATUSES).optional(),
  provinceCode: z.string().trim().max(10).optional(),
});

const houseFields = {
  name: z.string().trim().min(1).max(255),
  slug: z.string().trim().min(1).max(255).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  address: z.string().trim().min(1).max(255),
  wardCode: z.string().trim().max(10).nullable().optional(),
  wardName: z.string().trim().max(100).nullable().optional(),
  districtCode: z.string().trim().max(10).nullable().optional(),
  districtName: z.string().trim().max(100).nullable().optional(),
  provinceCode: z.string().trim().min(1).max(10),
  provinceName: z.string().trim().min(1).max(100),
  latitude: z.number().min(-90).max(90).nullable().transform((value) => value === null ? null : String(value)).optional(),
  longitude: z.number().min(-180).max(180).nullable().transform((value) => value === null ? null : String(value)).optional(),
  description: z.string().trim().max(10_000).nullable().optional(),
  rules: z.string().trim().max(10_000).nullable().optional(),
  parkingInfo: z.string().trim().max(255).nullable().optional(),
  curfewInfo: z.string().trim().max(255).nullable().optional(),
  allowDirectPayment: z.boolean().optional(),
  allowPlatformPayment: z.boolean().optional(),
  defaultBankAccountId: positiveId.nullable().optional(),
};

export const createHouseSchema = z.object(houseFields).superRefine((value, context) => {
  if (value.allowDirectPayment === false && value.allowPlatformPayment === false) {
    context.addIssue({ code: 'custom', path: ['allowPlatformPayment'], message: 'Phải bật ít nhất một hình thức thanh toán.' });
  }
  if ((value.latitude === undefined) !== (value.longitude === undefined) ||
    (value.latitude === null) !== (value.longitude === null)) {
    context.addIssue({ code: 'custom', path: ['latitude'], message: 'Phải cung cấp đồng thời vĩ độ và kinh độ.' });
  }
});

export const houseVisibilitySchema = z.object({
  visibility: z.enum(['published', 'hidden']),
});

export const reviewHouseSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  rejectReason: z.string().trim().min(1).max(500).nullable().optional(),
}).superRefine((value, context) => {
  if (value.decision === 'reject' && !value.rejectReason?.trim()) {
    context.addIssue({ code: 'custom', path: ['rejectReason'], message: 'Vui lòng nhập lý do từ chối.' });
  }
});

export const rejectHouseSchema = z.object({
  rejectReason: z.string().trim().min(1).max(500),
});

export const adminHideHouseSchema = z.object({
  reason: z.string().trim().max(500).nullable().optional(),
});

export const updateHouseSchema = z.object({
  name: houseFields.name.optional(),
  slug: houseFields.slug.optional(),
  address: houseFields.address.optional(),
  wardCode: houseFields.wardCode,
  wardName: houseFields.wardName,
  districtCode: houseFields.districtCode,
  districtName: houseFields.districtName,
  provinceCode: houseFields.provinceCode.optional(),
  provinceName: houseFields.provinceName.optional(),
  latitude: houseFields.latitude,
  longitude: houseFields.longitude,
  description: houseFields.description,
  rules: houseFields.rules,
  parkingInfo: houseFields.parkingInfo,
  curfewInfo: houseFields.curfewInfo,
  allowDirectPayment: houseFields.allowDirectPayment,
  allowPlatformPayment: houseFields.allowPlatformPayment,
  defaultBankAccountId: houseFields.defaultBankAccountId,
}).refine((value) => Object.keys(value).length > 0, 'Vui lòng cung cấp ít nhất một trường cần cập nhật.')
  .superRefine((value, context) => {
    if (value.allowDirectPayment === false && value.allowPlatformPayment === false) {
      context.addIssue({ code: 'custom', path: ['allowPlatformPayment'], message: 'Phải bật ít nhất một hình thức thanh toán.' });
    }
    if ((value.latitude !== undefined) !== (value.longitude !== undefined) ||
      ((value.latitude === null) !== (value.longitude === null) &&
        (value.latitude !== undefined || value.longitude !== undefined))) {
      context.addIssue({ code: 'custom', path: ['latitude'], message: 'Phải cập nhật đồng thời vĩ độ và kinh độ.' });
    }
  });

export const updateHousePaymentSettingsSchema = z.object({
  allowDirectPayment: z.boolean().optional(),
  allowPlatformPayment: z.boolean().optional(),
  defaultBankAccountId: positiveId.nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, 'Vui lòng cung cấp ít nhất một trường cần cập nhật.')
  .superRefine((value, context) => {
    if (value.allowDirectPayment === false && value.allowPlatformPayment === false) {
      context.addIssue({ code: 'custom', path: ['allowPlatformPayment'], message: 'Phải bật ít nhất một hình thức thanh toán.' });
    }
  });

export const attachImageSchema = z.object({
  mediaId: positiveId,
  isPrimary: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(65535).default(0),
});

export const updateImageSchema = z.object({
  isPrimary: z.literal(true).optional(),
  sortOrder: z.number().int().min(0).max(65535).optional(),
}).refine((value) => Object.keys(value).length > 0, 'Vui lòng cung cấp ít nhất một trường cần cập nhật.');

export const listRoomsQuerySchema = z.object({
  ...pageQuery,
  status: z.enum(ROOM_STATUSES).optional(),
  isListed: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
});

export const listAmenitiesQuerySchema = z.object(pageQuery);

export const createRoomSchema = z.object({
  roomNumber: z.string().trim().min(1).max(50),
  floor: z.number().int().min(-128).max(127).nullable().optional(),
  priceRoom: money,
  depositAmount: money.default('0'),
  area: area.nullable().optional(),
  maxPeople: z.number().int().min(1).max(255).default(1),
  isListed: z.boolean().default(true),
  description: z.string().trim().max(10_000).nullable().optional(),
});

export const updateRoomSchema = z.object({
  version: z.number().int().min(0),
  roomNumber: z.string().trim().min(1).max(50).optional(),
  floor: z.number().int().min(-128).max(127).nullable().optional(),
  priceRoom: money.optional(),
  depositAmount: money.optional(),
  area: area.nullable().optional(),
  maxPeople: z.number().int().min(1).max(255).optional(),
  isListed: z.boolean().optional(),
  description: z.string().trim().max(10_000).nullable().optional(),
}).refine((value) => Object.keys(value).some((key) => key !== 'version'), 'Vui lòng cung cấp ít nhất một trường cần cập nhật.');

export const updateRoomStatusSchema = z.object({
  status: z.enum(['available', 'maintenance']),
  version: z.number().int().min(0),
});

export const replaceRoomAmenitiesSchema = z.object({
  amenityIds: z.array(positiveId).max(100),
});

export const createRoomAssetSchema = z.object({
  name: z.string().trim().min(1).max(100),
  quantity: z.number().int().min(1).max(65535).default(1),
  conditionStatus: z.enum(ASSET_CONDITION_STATUSES).default('good'),
  note: z.string().trim().max(255).nullable().optional(),
});

export const updateRoomAssetSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  quantity: z.number().int().min(1).max(65535).optional(),
  conditionStatus: z.enum(ASSET_CONDITION_STATUSES).optional(),
  note: z.string().trim().max(255).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, 'Vui lòng cung cấp ít nhất một trường cần cập nhật.');

export const assignRoomServiceSchema = z.object({
  serviceId: positiveId,
  quantity: z.string().trim().regex(/^\d{1,8}(?:\.\d{1,2})?$/, 'Số lượng dịch vụ không hợp lệ.').default('1'),
  customPrice: money.nullable().optional(),
});

export const updateRoomServiceSchema = z.object({
  quantity: z.string().trim().regex(/^\d{1,8}(?:\.\d{1,2})?$/, 'Số lượng dịch vụ không hợp lệ.').optional(),
  customPrice: money.nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, 'Vui lòng cung cấp ít nhất một trường cần cập nhật.');

const roomServiceItemSchema = z.object({
  serviceId: positiveId,
  quantity: z.string().trim().regex(/^\d{1,8}(?:\.\d{1,2})?$/, 'Số lượng dịch vụ không hợp lệ.').default('1'),
  customPrice: money.nullable().optional(),
});

export const replaceRoomServicesSchema = z.object({
  services: z.array(roomServiceItemSchema).max(100),
}).superRefine((value, context) => {
  const ids = value.services.map((item) => item.serviceId);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: 'custom', path: ['services'], message: 'Danh sách dịch vụ không được trùng.' });
  }
});

export const listServicesQuerySchema = z.object({
  ...pageQuery,
  isActive: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
});

export const createServiceSchema = z.object({
  name: z.string().trim().min(1).max(100),
  unit: z.string().trim().min(1).max(50),
  price: money,
  calcType: z.enum(SERVICE_CALC_TYPES).default('per_room'),
  effectiveFrom: z.string().date().optional(),
});

export const updateServiceSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  unit: z.string().trim().min(1).max(50).optional(),
  price: money.optional(),
  calcType: z.enum(SERVICE_CALC_TYPES).optional(),
  isActive: z.boolean().optional(),
  effectiveFrom: z.string().date().optional(),
}).refine((value) => Object.keys(value).some((key) => key !== 'effectiveFrom'), 'Vui lòng cung cấp ít nhất một trường cần cập nhật.');

export const createServicePriceSchema = z.object({
  price: money,
  effectiveFrom: z.string().date(),
});

const staffRoleNameSchema = z.enum(['house_manager', 'house_caretaker', 'house_accountant']);

export const listStaffQuerySchema = z.object({
  ...pageQuery,
  roleName: staffRoleNameSchema.optional(),
  status: z.enum(['active', 'locked', 'pending_landlord_upgrade']).optional(),
});

export const assignStaffSchema = z.object({
  userId: positiveId.optional(),
  phone: phoneSchema.optional(),
  roleId: positiveId.optional(),
  roleName: staffRoleNameSchema.optional(),
  expiresAt: z.coerce.date().nullable().optional(),
}).superRefine((value, context) => {
  if ((value.userId === undefined) === (value.phone === undefined)) {
    context.addIssue({ code: 'custom', path: ['userId'], message: 'Phải cung cấp đúng một trong userId hoặc phone.' });
  }
  if ((value.roleId === undefined) === (value.roleName === undefined)) {
    context.addIssue({ code: 'custom', path: ['roleId'], message: 'Phải cung cấp đúng một trong roleId hoặc roleName.' });
  }
});

export const updateStaffAssignmentSchema = z.object({
  expiresAt: z.coerce.date().nullable(),
});

export const staffAssignmentParamSchema = z.object({
  houseId: positiveId,
  userId: positiveId,
  assignmentId: positiveId,
});

export const staffAssignmentByIdParamSchema = z.object({
  houseId: positiveId,
  userRoleId: positiveId,
});

export type ListHousesQuery = z.infer<typeof listHousesQuerySchema>;
export type CreateHouseInput = z.infer<typeof createHouseSchema>;
export type UpdateHouseInput = z.infer<typeof updateHouseSchema>;
export type UpdateHousePaymentSettingsInput = z.infer<typeof updateHousePaymentSettingsSchema>;
export type UpdateImageInput = z.infer<typeof updateImageSchema>;
export type ListRoomsQuery = z.infer<typeof listRoomsQuerySchema>;
export type ListAmenitiesQuery = z.infer<typeof listAmenitiesQuerySchema>;
export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
export type UpdateRoomStatusInput = z.infer<typeof updateRoomStatusSchema>;
export type ReplaceRoomServicesInput = z.infer<typeof replaceRoomServicesSchema>;
export type CreateRoomAssetInput = z.infer<typeof createRoomAssetSchema>;
export type UpdateRoomAssetInput = z.infer<typeof updateRoomAssetSchema>;
export type ListServicesQuery = z.infer<typeof listServicesQuerySchema>;
export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
export type CreateServicePriceInput = z.infer<typeof createServicePriceSchema>;
export type ListStaffQuery = z.infer<typeof listStaffQuerySchema>;
export type AssignStaffInput = z.infer<typeof assignStaffSchema>;
