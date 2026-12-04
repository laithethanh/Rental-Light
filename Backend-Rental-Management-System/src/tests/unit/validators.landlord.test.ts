import { describe, expect, it } from 'vitest';

import {
  listLandlordApplicationsQuerySchema,
  rejectLandlordApplicationSchema,
  suspendLandlordSchema,
  updateCommissionSchema,
} from '../../validators/adminLandlord.validator';
import {
  bankAccountIdParamSchema,
  bankAccountReauthSchema,
  createBankAccountSchema,
  updateBankAccountSchema,
} from '../../validators/bankAccount.validator';
import { upsertIdentitySchema } from '../../validators/identity.validator';
import { updateLandlordProfileSchema } from '../../validators/landlord.validator';

const tomorrow = (): string => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

describe('upsertIdentitySchema', () => {
  it('normalizes the id card number and accepts valid input', () => {
    const parsed = upsertIdentitySchema.parse({
      idCardNumber: '079 203 001234',
      idCardFrontMediaId: 1,
      idCardBackMediaId: 2,
    });

    expect(parsed.idCardNumber).toBe('079203001234');
  });

  it('rejects invalid id card numbers and future dates', () => {
    expect(
      upsertIdentitySchema.safeParse({
        idCardNumber: '123',
        idCardFrontMediaId: 1,
        idCardBackMediaId: 2,
      }).success,
    ).toBe(false);

    expect(
      upsertIdentitySchema.safeParse({
        idCardNumber: '079203001234',
        dateOfBirth: tomorrow(),
        idCardFrontMediaId: 1,
        idCardBackMediaId: 2,
      }).success,
    ).toBe(false);
  });

  it('rejects calendar dates that do not exist and accepts leap days', () => {
    const parseDate = (dateOfBirth: string) =>
      upsertIdentitySchema.safeParse({
        idCardNumber: '079203001234',
        dateOfBirth,
        idCardFrontMediaId: 1,
        idCardBackMediaId: 2,
      });

    expect(parseDate('2023-02-29').success).toBe(false);
    expect(parseDate('2024-02-31').success).toBe(false);
    expect(parseDate('2024-02-29').success).toBe(true);
  });

  it('validates both media ids, gender, and optional nullable fields', () => {
    const parsed = upsertIdentitySchema.parse({
      idCardNumber: '079203001234',
      idCardIssuedDate: null,
      idCardIssuedPlace: '  Công an TP.HCM  ',
      gender: 'male',
      hometown: null,
      permanentAddress: '  Quận 1, TP.HCM  ',
      idCardFrontMediaId: '10',
      idCardBackMediaId: 11,
    });

    expect(parsed).toMatchObject({
      idCardIssuedDate: null,
      idCardIssuedPlace: 'Công an TP.HCM',
      gender: 'male',
      hometown: null,
      permanentAddress: 'Quận 1, TP.HCM',
      idCardFrontMediaId: 10,
      idCardBackMediaId: 11,
    });

    expect(
      upsertIdentitySchema.safeParse({
        idCardNumber: '079203001234',
        gender: 'unknown',
        idCardFrontMediaId: 0,
        idCardBackMediaId: 2,
      }).success,
    ).toBe(false);
  });
});

describe('createBankAccountSchema', () => {
  it('normalizes account number and holder name', () => {
    const parsed = createBankAccountSchema.parse({
      otpCode: '123456',
      bankName: '  Vietcombank ',
      accountNumber: '0123 456 789',
      accountHolder: 'nguyễn văn đức',
    });

    expect(parsed.bankName).toBe('Vietcombank');
    expect(parsed.accountNumber).toBe('0123456789');
    expect(parsed.accountHolder).toBe('NGUYEN VAN DUC');
  });

  it('rejects short account numbers', () => {
    expect(
      createBankAccountSchema.safeParse({
        otpCode: '123456',
        bankName: 'VCB',
        accountNumber: '123',
        accountHolder: 'NGUYEN VAN DUC',
      }).success,
    ).toBe(false);
  });

  it('requires at least one field when updating', () => {
    expect(
      updateBankAccountSchema.safeParse({ otpCode: '123456' }).success,
    ).toBe(false);
  });

  it('validates nullable BIN and QR media id fields', () => {
    const parsed = createBankAccountSchema.parse({
      otpCode: '123456',
      bankName: 'VCB',
      bankBin: null,
      accountNumber: '123456789012',
      accountHolder: 'NGUYEN VAN A',
      qrCodeMediaId: '20',
    });

    expect(parsed.bankBin).toBeNull();
    expect(parsed.qrCodeMediaId).toBe(20);

    expect(
      createBankAccountSchema.safeParse({
        otpCode: '123456',
        bankName: 'VCB',
        accountNumber: '123456789012',
        accountHolder: 'NGUYEN VAN A',
        qrCodeMediaId: '1.5',
      }).success,
    ).toBe(false);
  });

  it('accepts a partial bank-account update and rejects invalid holder names', () => {
    expect(
      updateBankAccountSchema.parse({ otpCode: '123456', bankName: '  ACB  ' }).bankName,
    ).toBe('ACB');

    expect(
      updateBankAccountSchema.safeParse({
        otpCode: '123456',
        accountHolder: 'NGUYEN <ADMIN>',
      }).success,
    ).toBe(false);
  });
});

describe('bankAccountIdParamSchema', () => {
  it('coerces a positive account id', () => {
    expect(bankAccountIdParamSchema.parse({ accountId: '12' }).accountId).toBe(12);
    expect(bankAccountIdParamSchema.safeParse({ accountId: '0' }).success).toBe(false);
  });
});

describe('bankAccountReauthSchema', () => {
  it('requires a six-digit OTP', () => {
    expect(bankAccountReauthSchema.safeParse({ otpCode: '123456' }).success).toBe(true);
    expect(bankAccountReauthSchema.safeParse({ otpCode: '12345' }).success).toBe(false);
  });
});

describe('admin landlord validators', () => {
  it('coerces application pagination and trims search text', () => {
    expect(
      listLandlordApplicationsQuerySchema.parse({
        page: '2',
        limit: '50',
        kycStatus: 'pending',
        search: '  minh anh  ',
      }),
    ).toMatchObject({ page: 2, limit: 50, kycStatus: 'pending', search: 'minh anh' });

    expect(listLandlordApplicationsQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(listLandlordApplicationsQuerySchema.safeParse({ kycStatus: 'unknown' }).success).toBe(
      false,
    );
  });

  it('requires a non-empty bounded reason when rejecting or suspending', () => {
    expect(rejectLandlordApplicationSchema.parse({ reason: '  Hồ sơ chưa hợp lệ  ' }).reason).toBe(
      'Hồ sơ chưa hợp lệ',
    );
    expect(suspendLandlordSchema.parse({ reason: '  Vi phạm điều khoản  ' }).reason).toBe(
      'Vi phạm điều khoản',
    );

    expect(rejectLandlordApplicationSchema.safeParse({ reason: ' ' }).success).toBe(false);
    expect(suspendLandlordSchema.safeParse({ reason: 'x'.repeat(501) }).success).toBe(false);
  });
});

describe('updateCommissionSchema', () => {
  it('normalizes a valid percentage to two decimals', () => {
    expect(updateCommissionSchema.parse({ commissionPercent: 10.5 }).commissionPercent).toBe(
      '10.50',
    );
    expect(updateCommissionSchema.parse({ commissionPercent: null }).commissionPercent).toBeNull();
  });

  it('rejects out-of-range and non numeric values', () => {
    expect(updateCommissionSchema.safeParse({ commissionPercent: -1 }).success).toBe(false);
    expect(updateCommissionSchema.safeParse({ commissionPercent: 101 }).success).toBe(false);
    expect(updateCommissionSchema.safeParse({ commissionPercent: 'abc' }).success).toBe(false);
  });
});

describe('updateLandlordProfileSchema', () => {
  it('rejects an empty patch', () => {
    expect(updateLandlordProfileSchema.safeParse({}).success).toBe(false);
  });

  it('accepts a display name patch', () => {
    expect(
      updateLandlordProfileSchema.safeParse({ displayName: 'Nhà trọ Minh Anh' }).success,
    ).toBe(true);
  });
});
