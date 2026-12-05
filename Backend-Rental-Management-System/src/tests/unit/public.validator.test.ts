import { describe, expect, it } from 'vitest';

import { publicSearchQuerySchema } from '../../validators/public.validator';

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
});
