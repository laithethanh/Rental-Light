import { describe, expect, it } from 'vitest';
import {
  assignStaffSchema,
  createHouseSchema,
  createRoomSchema,
  houseVisibilitySchema,
  reviewHouseSchema,
  replaceRoomAmenitiesSchema,
  updateHouseSchema,
  updateRoomSchema,
  updateRoomAssetSchema,
  updateRoomServiceSchema,
  updateServiceSchema,
} from '../../validators/property.validator';

describe('property validators', () => {
  it('requires at least one enabled house payment mode', () => {
    const result = createHouseSchema.safeParse({
      name: 'Nhà A',
      slug: 'nha-a',
      address: '1 Đường A',
      provinceCode: '79',
      provinceName: 'TP. Hồ Chí Minh',
      allowDirectPayment: false,
      allowPlatformPayment: false,
    });

    expect(result.success).toBe(false);
  });

  it('requires latitude and longitude to be supplied as a pair', () => {
    const result = createHouseSchema.safeParse({
      name: 'Nhà A',
      slug: 'nha-a',
      address: '1 Đường A',
      provinceCode: '79',
      provinceName: 'TP. Hồ Chí Minh',
      latitude: 10.762622,
    });

    expect(result.success).toBe(false);
  });

  it('normalizes coordinates to decimal strings', () => {
    const result = createHouseSchema.parse({
      name: 'Nhà A',
      slug: 'nha-a',
      address: '1 Đường A',
      provinceCode: '79',
      provinceName: 'TP. Hồ Chí Minh',
      latitude: 10.762622,
      longitude: 106.660172,
    });

    expect(result.latitude).toBe('10.762622');
    expect(result.longitude).toBe('106.660172');
  });

  it('preserves explicitly null coordinates in house creation', () => {
    const result = createHouseSchema.parse({
      name: 'Nhà A',
      slug: 'nha-a',
      address: '1 Đường A',
      provinceCode: '79',
      provinceName: 'TP. Hồ Chí Minh',
      latitude: null,
      longitude: null,
    });

    expect(result.latitude).toBeNull();
    expect(result.longitude).toBeNull();
  });

  it('validates update-house payment and paired coordinate combinations', () => {
    const base = { name: 'Nhà B' };
    expect(updateHouseSchema.safeParse({ ...base, allowDirectPayment: false, allowPlatformPayment: false }).success).toBe(false);
    expect(updateHouseSchema.safeParse({ ...base, latitude: 10 }).success).toBe(false);
    expect(updateHouseSchema.safeParse({ ...base, latitude: null, longitude: 106 }).success).toBe(false);
    expect(updateHouseSchema.safeParse({ ...base, latitude: null, longitude: null }).success).toBe(true);
    expect(updateHouseSchema.safeParse({ ...base, latitude: 10, longitude: 106 }).success).toBe(true);
    expect(updateHouseSchema.safeParse({ ...base, longitude: 106 }).success).toBe(false);
    expect(updateHouseSchema.safeParse({ ...base, latitude: 10, longitude: null }).success).toBe(false);
    expect(updateHouseSchema.safeParse({ name: '   ' }).success).toBe(false);
  });

  it('requires a reason only for rejected house reviews', () => {
    expect(reviewHouseSchema.safeParse({ decision: 'approve' }).success).toBe(true);
    expect(reviewHouseSchema.safeParse({ decision: 'reject', rejectReason: '   ' }).success).toBe(false);
    expect(reviewHouseSchema.safeParse({ decision: 'reject', rejectReason: 'Missing legal papers' }).success).toBe(true);
  });

  it('keeps room prices as decimal strings and applies defaults', () => {
    const result = createRoomSchema.parse({
      roomNumber: 'P101',
      priceRoom: '3500000.00',
    });

    expect(result.priceRoom).toBe('3500000.00');
    expect(result.depositAmount).toBe('0');
    expect(result.maxPeople).toBe(1);
  });

  it('requires the current version for optimistic room updates', () => {
    expect(updateRoomSchema.safeParse({ roomNumber: 'P102' }).success).toBe(false);
    expect(updateRoomSchema.safeParse({ version: 2, roomNumber: 'P102' }).success).toBe(true);
    expect(updateRoomSchema.safeParse({ version: 2 }).success).toBe(false);
  });

  it('deduplicates nothing silently and rejects invalid amenity ids', () => {
    expect(replaceRoomAmenitiesSchema.safeParse({ amenityIds: [1, 2, 3] }).success).toBe(true);
    expect(replaceRoomAmenitiesSchema.safeParse({ amenityIds: [1, 0] }).success).toBe(false);
  });

  it('only permits assignable house staff role IDs and valid staff IDs structurally', () => {
    expect(assignStaffSchema.safeParse({ userId: 2, roleId: 3, expiresAt: null }).success).toBe(true);
    expect(assignStaffSchema.safeParse({ userId: 0, roleId: 3 }).success).toBe(false);
  });

  it('requires exactly one user identity and exactly one role selector for staff assignment', () => {
    expect(assignStaffSchema.safeParse({ roleId: 3 }).success).toBe(false);
    expect(assignStaffSchema.safeParse({ userId: 2, phone: '0900000000', roleId: 3 }).success).toBe(false);
    expect(assignStaffSchema.safeParse({ userId: 2 }).success).toBe(false);
    expect(assignStaffSchema.safeParse({ userId: 2, roleId: 3, roleName: 'house_manager' }).success).toBe(false);
  });

  it('accepts only explicit visibility transitions', () => {
    expect(houseVisibilitySchema.safeParse({ visibility: 'hidden' }).success).toBe(true);
    expect(houseVisibilitySchema.safeParse({ visibility: 'draft' }).success).toBe(false);
  });

  it('requires at least one changed field for room assets, room services and house services', () => {
    expect(updateRoomAssetSchema.safeParse({}).success).toBe(false);
    expect(updateRoomAssetSchema.safeParse({ quantity: 3 }).success).toBe(true);
    expect(updateRoomServiceSchema.safeParse({}).success).toBe(false);
    expect(updateRoomServiceSchema.safeParse({ customPrice: null }).success).toBe(true);
    expect(updateServiceSchema.safeParse({}).success).toBe(false);
    expect(updateServiceSchema.safeParse({ effectiveFrom: '2026-01-01' }).success).toBe(false);
    expect(updateServiceSchema.safeParse({ effectiveFrom: '2026-01-01', price: '1200' }).success).toBe(true);
  });
});
