import { describe, expect, it } from 'vitest';

import {
  publicHouseSlugParamSchema,
  publicRoomIdParamSchema,
  publicSearchQuerySchema,
} from '../../validators/public.validator';

describe('publicSearchQuerySchema', () => {
  it('defaults the limit and drops empty amenities filters', () => {
    expect(publicSearchQuerySchema.parse({})).toMatchObject({ limit: 20 });
    expect(publicSearchQuerySchema.parse({ amenities: '' }).amenities).toBeUndefined();
    expect(
      publicSearchQuerySchema.parse({ amenities: null as unknown as string }).amenities,
    ).toBeUndefined();
  });

  it('coerces amenities from arrays and comma-separated strings', () => {
    expect(
      publicSearchQuerySchema.parse({ amenities: [1, '2'] as unknown as number[] }).amenities,
    ).toEqual([1, 2]);
    expect(publicSearchQuerySchema.parse({ amenities: '1, 2' }).amenities).toEqual([1, 2]);
  });

  it('rejects an inverted price range', () => {
    const result = publicSearchQuerySchema.safeParse({ minPrice: '100', maxPrice: '50' });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['minPrice']);
    }
  });

  it('rejects an inverted area range', () => {
    const result = publicSearchQuerySchema.safeParse({ minArea: '100', maxArea: '50' });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['minArea']);
    }
  });

  it('accepts matching ranges', () => {
    const result = publicSearchQuerySchema.parse({
      minPrice: '50',
      maxPrice: '100',
      minArea: '10',
      maxArea: '20',
    });

    expect(result.minPrice).toBe('50');
    expect(result.maxArea).toBe('20');
  });

  it('allows equal price and area bounds', () => {
    expect(() =>
      publicSearchQuerySchema.parse({ minPrice: '50', maxPrice: '50', minArea: '10', maxArea: '10' }),
    ).not.toThrow();
  });

  it('coerces and bounds the limit', () => {
    expect(publicSearchQuerySchema.parse({ limit: '5' }).limit).toBe(5);
    expect(publicSearchQuerySchema.parse({ limit: 50 }).limit).toBe(50);
    expect(publicSearchQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(publicSearchQuerySchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(publicSearchQuerySchema.safeParse({ limit: 1.5 }).success).toBe(false);
  });

  it('validates the cursor format and length', () => {
    expect(publicSearchQuerySchema.parse({ cursor: 'abc_-123' }).cursor).toBe('abc_-123');
    expect(publicSearchQuerySchema.safeParse({ cursor: 'abc+123' }).success).toBe(false);
    expect(publicSearchQuerySchema.safeParse({ cursor: 'a'.repeat(201) }).success).toBe(false);
  });

  it('validates region names, money and decimal fields', () => {
    expect(
      publicSearchQuerySchema.parse({ provinceName: 'Hồ Chí Minh', maxPrice: '10.50' }).provinceName,
    ).toBe('Hồ Chí Minh');
    expect(publicSearchQuerySchema.safeParse({ provinceName: '' }).success).toBe(false);
    expect(publicSearchQuerySchema.safeParse({ provinceName: 'a'.repeat(101) }).success).toBe(false);
    expect(publicSearchQuerySchema.safeParse({ minPrice: '10.555' }).success).toBe(false);
    expect(publicSearchQuerySchema.safeParse({ minArea: '-1' }).success).toBe(false);
  });

  it('rejects non-positive, non-integer and oversized amenity lists', () => {
    expect(publicSearchQuerySchema.safeParse({ amenities: [0] }).success).toBe(false);
    expect(publicSearchQuerySchema.safeParse({ amenities: '1,abc' }).success).toBe(false);
    expect(
      publicSearchQuerySchema.safeParse({ amenities: Array.from({ length: 21 }, (_, i) => i + 1) })
        .success,
    ).toBe(false);
  });
});

describe('public route param schemas', () => {
  it('accepts a trimmed, non-empty house slug', () => {
    expect(publicHouseSlugParamSchema.parse({ slug: '  house-1  ' }).slug).toBe('house-1');
    expect(publicHouseSlugParamSchema.safeParse({ slug: '   ' }).success).toBe(false);
    expect(publicHouseSlugParamSchema.safeParse({ slug: 'a'.repeat(256) }).success).toBe(false);
  });

  it('coerces the room id to a positive integer', () => {
    expect(publicRoomIdParamSchema.parse({ roomId: '5' }).roomId).toBe(5);
    expect(publicRoomIdParamSchema.safeParse({ roomId: '0' }).success).toBe(false);
    expect(publicRoomIdParamSchema.safeParse({ roomId: '-1' }).success).toBe(false);
    expect(publicRoomIdParamSchema.safeParse({ roomId: '1.5' }).success).toBe(false);
    expect(publicRoomIdParamSchema.safeParse({ roomId: 'abc' }).success).toBe(false);
  });
});
