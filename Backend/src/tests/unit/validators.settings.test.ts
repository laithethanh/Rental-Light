import { describe, expect, it } from 'vitest';
import { updateSettingsSchema } from '../../validators/settings.validator';

describe('Settings validators', () => {
  it('accepts numeric settings updates', () => {
    expect(
      updateSettingsSchema.parse({
        vatPercent: 8,
        subscriptionPricePerRoom: 10000,
        subscriptionGraceDays: 7,
        subscriptionWarnDaysBefore: 3,
      }),
    ).toEqual({
      vatPercent: 8,
      subscriptionPricePerRoom: 10000,
      subscriptionGraceDays: 7,
      subscriptionWarnDaysBefore: 3,
    });
  });

  it('rejects null and blank values instead of coercing them to zero', () => {
    expect(updateSettingsSchema.safeParse({ vatPercent: null }).success).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ subscriptionPricePerRoom: null }).success,
    ).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ subscriptionGraceDays: '' }).success,
    ).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ subscriptionWarnDaysBefore: '   ' }).success,
    ).toBe(false);
  });

  it('requires at least one field and enforces ranges', () => {
    expect(updateSettingsSchema.safeParse({}).success).toBe(false);
    expect(updateSettingsSchema.safeParse({ vatPercent: -1 }).success).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ subscriptionGraceDays: 1.5 }).success,
    ).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ subscriptionWarnDaysBefore: 31 }).success,
    ).toBe(false);
  });
});
