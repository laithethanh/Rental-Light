import { describe, expect, it } from 'vitest';
import {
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
  it('requires latitude and longitude to be supplied as a pair', () => {
    const result = createHouseSchema.safeParse({
      name: 'Nhà A',
      slug: 'nha-a',
      address: '1 Đường A',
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
      provinceName: 'TP. Hồ Chí Minh',
      latitude: 10.762622,
      longitude: 106.660172,
    });

    expect(result.latitude).toBe('10.762622');
    expect(result.longitude).toBe('106.660172');
  });

  it('defaults and validates the five house property types only', () => {
    const base = {
      name: 'Nhà A',
      slug: 'nha-a',
      address: '1 Đường A',
      provinceName: 'TP. Hồ Chí Minh',
    };

    expect(createHouseSchema.parse(base).propertyType).toBe('phong_tro');
    for (const propertyType of [
      'phong_tro',
      'nha_nguyen_can',
      'can_ho_chung_cu',
      'can_ho_mini',
      'can_ho_dich_vu',
    ]) {
      expect(createHouseSchema.safeParse({ ...base, propertyType }).success).toBe(true);
      expect(updateHouseSchema.safeParse({ propertyType }).success).toBe(true);
    }
    expect(createHouseSchema.safeParse({ ...base, propertyType: 'o_ghep' }).success).toBe(false);
    expect(updateHouseSchema.safeParse({ propertyType: 'o_ghep' }).success).toBe(false);
  });

  it('never accepts propertyType on room create or update payloads', () => {
    const created = createRoomSchema.parse({
      roomNumber: 'P101',
      priceRoom: '3500000.00',
      propertyType: 'can_ho_mini',
    });
    const updated = updateRoomSchema.parse({
      version: 2,
      roomNumber: 'P102',
      propertyType: 'can_ho_mini',
    });

    expect(created).not.toHaveProperty('propertyType');
    expect(updated).not.toHaveProperty('propertyType');
  });

  it('preserves explicitly null coordinates in house creation', () => {
    const result = createHouseSchema.parse({
      name: 'Nhà A',
      slug: 'nha-a',
      address: '1 Đường A',
      provinceName: 'TP. Hồ Chí Minh',
      latitude: null,
      longitude: null,
    });

    expect(result.latitude).toBeNull();
    expect(result.longitude).toBeNull();
  });

  it('validates update-house coordinate combinations', () => {
    const base = { name: 'Nhà B' };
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
