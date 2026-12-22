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

  it('accepts platform and operational settings updates', () => {
    expect(
      updateSettingsSchema.parse({
        appName: '  Rental System  ',
        logoMediaId: null,
        supportPhone: ' 0900000000 ',
        supportEmail: 'support@example.com',
        currency: 'vnd',
        timeZone: 'Asia/Ho_Chi_Minh',
        defaultCommissionPercent: 5,
        depositHoldHours: 12,
        lateFeePercent: 1.5,
        lateFeeGraceDays: 3,
        paymentProvider: 'vnpay',
      }),
    ).toEqual({
      appName: 'Rental System',
      logoMediaId: null,
      supportPhone: '0900000000',
      supportEmail: 'support@example.com',
      currency: 'VND',
      timeZone: 'Asia/Ho_Chi_Minh',
      defaultCommissionPercent: 5,
      depositHoldHours: 12,
      lateFeePercent: 1.5,
      lateFeeGraceDays: 3,
      paymentProvider: 'vnpay',
    });
  });

  it('validates platform and operational settings ranges', () => {
    expect(updateSettingsSchema.safeParse({ appName: '   ' }).success).toBe(false);
    expect(updateSettingsSchema.safeParse({ logoMediaId: 0 }).success).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ supportEmail: 'invalid' }).success,
    ).toBe(false);
    expect(updateSettingsSchema.safeParse({ currency: 'VNDD' }).success).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ timeZone: 'Invalid/Zone' }).success,
    ).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ defaultCommissionPercent: 101 }).success,
    ).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ depositHoldHours: 0 }).success,
    ).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ depositHoldHours: 1.5 }).success,
    ).toBe(false);
    expect(updateSettingsSchema.safeParse({ lateFeePercent: 101 }).success).toBe(false);
    expect(updateSettingsSchema.safeParse({ lateFeeGraceDays: 31 }).success).toBe(false);
    expect(updateSettingsSchema.safeParse({ paymentProvider: 'momo' }).success).toBe(false);
  });
});
