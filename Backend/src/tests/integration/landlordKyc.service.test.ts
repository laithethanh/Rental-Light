import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { bankAccountCipher, idCardCipher } from '../../config/fieldEncryption';
import {
  approveLandlordApplication,
  getLandlordApplicationDetail,
  listLandlordApplications,
  reinstateLandlord,
  rejectLandlordApplication,
  suspendLandlord,
  updateLandlordCommission,
} from '../../services/adminLandlord.service';
import {
  createMyBankAccount,
  deactivateMyBankAccount,
  listMyBankAccounts,
  setDefaultBankAccount,
  updateMyBankAccount,
} from '../../services/bankAccount.service';
import { getMyIdentity, upsertMyIdentity } from '../../services/identity.service';
import {
  assertLandlordApproved,
  isLandlordApproved,
} from '../../services/landlordAccess.service';
import {
  getMyLandlordProfile,
  submitLandlordApplication,
  updateMyLandlordProfile,
} from '../../services/landlord.service';
import { hashPassword } from '../../services/password.service';
import { sendBankAccountChangeOtp } from '../../services/otp.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createRoleAssignment,
  createUser,
  findRoleId,
  insertRow,
  nextSequence,
  updateRow,
} from '../helpers/factories';
import { createTestOtp, getTestOtp } from '../helpers/otp';
import type { UpsertIdentityInput } from '../../validators/identity.validator';

const context = { userAgent: 'vitest-agent/1.0', ipAddress: '10.6.6.6' };
const PASSWORD = 'Secret123!';

const expectAppError = async (promise: Promise<unknown>, code: string): Promise<void> => {
  await expect(promise).rejects.toMatchObject({ code });
};

const createMedia = async (
  userId: number,
  purpose: 'kyc' | 'bank_qr' = 'kyc',
): Promise<number> => {
  const n = nextSequence();

  return insertRow(sequelize, 'media_assets', {
    publicId: `${purpose}/${n}`,
    resourceType: 'image',
    deliveryType: 'upload',
    format: 'jpg',
    mimeType: 'image/jpeg',
    bytes: 1024,
    purpose,
    status: 'uploaded',
    uploadedBy: userId,
  });
};

const createIdentity = async (userId: number, idCardNumber = '079203001234') => {
  const front = await createMedia(userId);
  const back = await createMedia(userId);

  return upsertMyIdentity(
    userId,
    {
      idCardNumber,
      idCardFrontMediaId: front,
      idCardBackMediaId: back,
    },
    context,
  );
};

const approveProfile = async (userId: number): Promise<void> => {
  await insertRow(sequelize, 'landlord_profiles', {
    userId,
    displayName: 'Test Landlord',
    kycStatus: 'approved',
  });
};

const createApprovedLandlord = async (
  idCardNumber = '079203001234',
): Promise<number> => {
  const userId = await createUser(sequelize, { password: await hashPassword(PASSWORD) });
  await createIdentity(userId, idCardNumber);
  await approveProfile(userId);
  return userId;
};

const createLandlordApplicant = async (): Promise<number> => {
  const userId = await createUser(sequelize);
  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, 'landlord'),
    scopeType: 'self',
  });
  return userId;
};

const rawRow = async <T extends object>(
  sql: string,
  replacements: unknown[] = [],
): Promise<T | null> => {
  const rows = await sequelize.query<T>(sql, {
    replacements,
    type: QueryTypes.SELECT,
  });
  return rows[0] ?? null;
};

const createBankAccountOtp = async (userId: number, code = '123456'): Promise<string> => {
  const user = await rawRow<{ phone: string }>('SELECT phone FROM users WHERE id = ?', [userId]);

  if (user === null) {
    throw new Error(`Test user ${userId} was not found.`);
  }

  await createTestOtp({
    userId,
    target: user.phone,
    channel: 'sms',
    purpose: 'bank_account_change',
    code,
  });

  return code;
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('identity service', () => {
  it('encrypts the id card number, stores a blind index and attaches media', async () => {
    const userId = await createUser(sequelize);

    const view = await createIdentity(userId);

    const row = await rawRow<{ idCardNumber: string; idCardHash: string }>(
      'SELECT idCardNumber, idCardHash FROM user_identities WHERE userId = ?',
      [userId],
    );

    expect(view.idCardNumberMasked).toBe('*********234');
    expect(row?.idCardNumber.startsWith('v1:')).toBe(true);
    expect(row?.idCardNumber).not.toContain('079203001234');
    expect(row?.idCardHash).toBe(
      idCardCipher.blindIndex('079203001234'),
    );

    const media = await sequelize.query<{ status: string }>(
      "SELECT status FROM media_assets WHERE purpose = 'kyc' ORDER BY id",
      { type: QueryTypes.SELECT },
    );
    expect(media.map((item) => item.status)).toEqual(['attached', 'attached']);
  });

  it('rejects an id card number already used by another user', async () => {
    const first = await createUser(sequelize);
    const second = await createUser(sequelize);
    await createIdentity(first);

    await expectAppError(createIdentity(second), 'ID_CARD_ALREADY_USED');
  });

  it('keeps an approved landlord profile and published houses when identity changes', async () => {
    const userId = await createUser(sequelize);
    await createIdentity(userId);
    await approveProfile(userId);
    const houseId = await createHouse(sequelize, userId, { listingStatus: 'published' });

    await createIdentity(userId, '079203009999');

    const profile = await rawRow<{ kycStatus: string }>(
      'SELECT kycStatus FROM landlord_profiles WHERE userId = ?',
      [userId],
    );
    const house = await rawRow<{ listingStatus: string }>(
      'SELECT listingStatus FROM houses WHERE id = ?',
      [houseId],
    );
    const reset = await rawRow<{ actionType: string }>(
      "SELECT actionType FROM activity_logs WHERE actionType = 'landlord.kyc.reset' LIMIT 1",
    );

    expect(profile?.kycStatus).toBe('approved');
    expect(house?.listingStatus).toBe('published');
    expect(reset).toBeNull();
    expect(
      await rawRow<{ actionType: string }>(
        "SELECT actionType FROM activity_logs WHERE actionType = 'identity.update' LIMIT 1",
      ),
    ).not.toBeNull();
  });

  it('keeps approval when any omitted identity detail changes', async () => {
    const userId = await createUser(sequelize);
    const identity = await createIdentity(userId);
    await approveProfile(userId);

    await upsertMyIdentity(
      userId,
      {
        idCardNumber: '079203001234',
        idCardIssuedDate: '2020-01-15',
        idCardIssuedPlace: 'Cục Cảnh sát QLHC về TTXH',
        gender: 'male',
        hometown: 'Hà Nội',
        permanentAddress: '1 Đường Mẫu, Hà Nội',
        idCardFrontMediaId: identity.idCardFrontMediaId as number,
        idCardBackMediaId: identity.idCardBackMediaId as number,
      },
      context,
    );

    const profile = await rawRow<{ kycStatus: string }>(
      'SELECT kycStatus FROM landlord_profiles WHERE userId = ?',
      [userId],
    );

    expect(profile?.kycStatus).toBe('approved');
  });
});

describe('landlord application service', () => {
  it('requires a verified phone and a complete identity', async () => {
    const unverified = await createLandlordApplicant();
    await updateRow(sequelize, 'users', unverified, { phoneVerifiedAt: null });
    await expectAppError(
      submitLandlordApplication(unverified, {}, context),
      'PHONE_NOT_VERIFIED',
    );

    const noIdentity = await createLandlordApplicant();
    await expectAppError(
      submitLandlordApplication(noIdentity, {}, context),
      'IDENTITY_INCOMPLETE',
    );
  });

  it('submits, approves, assigns the landlord role and blocks duplicate approval', async () => {
    const userId = await createLandlordApplicant();
    await createIdentity(userId);
    const adminId = await createUser(sequelize);

    const submitted = await submitLandlordApplication(
      userId,
      { displayName: 'Nhà trọ Minh Anh' },
      context,
    );
    expect(submitted.kycStatus).toBe('pending');

    await approveLandlordApplication(adminId, userId, context);

    const profile = await getMyLandlordProfile(userId);
    expect(profile.profile?.kycStatus).toBe('approved');

    const role = await rawRow<{ name: string }>(
      `SELECT r.name FROM user_roles ur
         JOIN roles r ON r.id = ur.roleId
        WHERE ur.userId = ? AND ur.revokedAt IS NULL`,
      [userId],
    );
    expect(role?.name).toBe('landlord');

    await expectAppError(
      approveLandlordApplication(adminId, userId, context),
      'LANDLORD_KYC_INVALID_STATE',
    );
  });

  it('rejects a pending application and allows the user to reapply', async () => {
    const userId = await createLandlordApplicant();
    await createIdentity(userId);
    const adminId = await createUser(sequelize);

    await submitLandlordApplication(userId, {}, context);
    await rejectLandlordApplication(adminId, userId, 'Ảnh CCCD bị mờ', context);

    const rejected = await getMyLandlordProfile(userId);
    expect(rejected.profile?.kycStatus).toBe('rejected');
    expect(rejected.profile?.rejectReason).toBe('Ảnh CCCD bị mờ');

    const reapplied = await submitLandlordApplication(userId, {}, context);
    expect(reapplied.kycStatus).toBe('pending');
  });

  it('suspends an approved landlord and blocks resubmission', async () => {
    const userId = await createLandlordApplicant();
    await createIdentity(userId);
    const adminId = await createUser(sequelize);
    await submitLandlordApplication(userId, {}, context);
    await approveLandlordApplication(adminId, userId, context);

    await suspendLandlord(adminId, userId, 'Vi phạm quy định', context);

    const profile = await getMyLandlordProfile(userId);
    expect(profile.profile?.kycStatus).toBe('suspended');

    await expectAppError(
      submitLandlordApplication(userId, {}, context),
      'LANDLORD_SUSPENDED',
    );
  });
});

describe('bank account service', () => {
  it('issues bank-account OTP only for an approved landlord and binds it to the verified phone', async () => {
    const userId = await createApprovedLandlord();

    const result = await sendBankAccountChangeOtp(userId);
    const user = await rawRow<{ phone: string }>('SELECT phone FROM users WHERE id = ?', [userId]);
    const otp = await getTestOtp({
      userId,
      target: user?.phone ?? '',
      channel: 'sms',
      purpose: 'bank_account_change',
    });

    expect(result.channel).toBe('sms');
    expect(otp).toMatchObject({
      userId,
      target: user?.phone,
      channel: 'sms',
      purpose: 'bank_account_change',
    });

    await expectAppError(sendBankAccountChangeOtp(userId), 'OTP_RESEND_TOO_SOON');
  });

  it('creates an encrypted default account and a secondary account', async () => {
    const userId = await createApprovedLandlord();
    const otpCode = await createBankAccountOtp(userId);

    const first = await createMyBankAccount(
      userId,
      {
        otpCode,
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'Nguyễn Văn Đức',
      },
      context,
    );

    expect(first.isDefault).toBe(true);
    expect(first.accountNumberMasked).toBe('******6789');
    expect(first.accountHolder).toBe('NGUYEN VAN DUC');

    const row = await rawRow<{ accountNumber: string; accountNumberHash: string }>(
      'SELECT accountNumber, accountNumberHash FROM bank_accounts WHERE id = ?',
      [first.id],
    );
    expect(row?.accountNumber.startsWith('v1:')).toBe(true);
    expect(row?.accountNumber).not.toContain('0123456789');
    expect(row?.accountNumberHash).toBe(bankAccountCipher.blindIndex('0123456789'));

    const second = await createMyBankAccount(
      userId,
      {
        otpCode: await createBankAccountOtp(userId),
        bankName: 'Techcombank',
        accountNumber: '9876543210',
        accountHolder: 'NGUYEN VAN DUC',
      },
      context,
    );

    expect(second.isDefault).toBe(false);
    expect((await listMyBankAccounts(userId)).map((account) => account.id)).toContain(
      second.id,
    );
  });

  it('rejects a duplicate account and an incorrect OTP', async () => {
    const userId = await createApprovedLandlord();
    const input = {
      otpCode: await createBankAccountOtp(userId),
      bankName: 'Vietcombank',
      accountNumber: '0123456789',
      accountHolder: 'NGUYEN VAN DUC',
    };

    await createMyBankAccount(userId, input, context);

    const duplicateInput = { ...input, otpCode: await createBankAccountOtp(userId) };
    await expectAppError(
      createMyBankAccount(userId, duplicateInput, context),
      'BANK_ACCOUNT_DUPLICATE',
    );
    await createBankAccountOtp(userId);
    await expectAppError(
      createMyBankAccount(userId, { ...input, otpCode: '000000' }, context),
      'OTP_INVALID',
    );
  });

  it('switches the default account and promotes a replacement on deactivation', async () => {
    const userId = await createApprovedLandlord();
    const first = await createMyBankAccount(
      userId,
      {
        otpCode: await createBankAccountOtp(userId),
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'NGUYEN VAN DUC',
      },
      context,
    );
    const second = await createMyBankAccount(
      userId,
      {
        otpCode: await createBankAccountOtp(userId),
        bankName: 'Techcombank',
        accountNumber: '9876543210',
        accountHolder: 'NGUYEN VAN DUC',
      },
      context,
    );

    await setDefaultBankAccount(userId, second.id, await createBankAccountOtp(userId), context);
    const afterSwitch = await listMyBankAccounts(userId);
    expect(afterSwitch.find((account) => account.id === first.id)?.isDefault).toBe(false);
    expect(afterSwitch.find((account) => account.id === second.id)?.isDefault).toBe(true);

    await deactivateMyBankAccount(
      userId,
      second.id,
      await createBankAccountOtp(userId),
      context,
    );
    const afterDeactivate = await listMyBankAccounts(userId);
    expect(afterDeactivate.find((account) => account.id === second.id)?.isActive).toBe(false);
    expect(afterDeactivate.find((account) => account.id === first.id)?.isDefault).toBe(true);
  });

  it('blocks editing an account referenced by a house and deactivating it', async () => {
    const userId = await createApprovedLandlord();
    const account = await createMyBankAccount(
      userId,
      {
        otpCode: await createBankAccountOtp(userId),
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'NGUYEN VAN DUC',
      },
      context,
    );
    await createHouse(sequelize, userId, {});
    await sequelize.query('UPDATE houses SET defaultBankAccountId = ? WHERE landlordId = ?', {
      replacements: [account.id, userId],
      type: QueryTypes.UPDATE,
    });

    await expectAppError(
      updateMyBankAccount(
        userId,
        account.id,
        { otpCode: await createBankAccountOtp(userId), accountNumber: '111222333' },
        context,
      ),
      'BANK_ACCOUNT_IN_USE',
    );

    await expectAppError(
      deactivateMyBankAccount(userId, account.id, await createBankAccountOtp(userId), context),
      'BANK_ACCOUNT_IN_USE',
    );
  });

  it('blocks all bank account writes for a suspended landlord', async () => {
    const userId = await createApprovedLandlord();
    const adminId = await createUser(sequelize);
    const publishedHouseId = await createHouse(sequelize, userId, {
      listingStatus: 'published',
    });
    const draftHouseId = await createHouse(sequelize, userId, { listingStatus: 'draft' });

    const account = await createMyBankAccount(
      userId,
      {
        otpCode: await createBankAccountOtp(userId),
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'NGUYEN VAN DUC',
      },
      context,
    );

    await suspendLandlord(adminId, userId, 'Vi phạm quy định', context);

    const publishedHouse = await rawRow<{ listingStatus: string }>(
      'SELECT listingStatus FROM houses WHERE id = ?',
      [publishedHouseId],
    );
    const draftHouse = await rawRow<{ listingStatus: string }>(
      'SELECT listingStatus FROM houses WHERE id = ?',
      [draftHouseId],
    );

    expect(publishedHouse?.listingStatus).toBe('hidden');
    expect(draftHouse?.listingStatus).toBe('draft');

    await expectAppError(
      createMyBankAccount(
        userId,
        {
          otpCode: await createBankAccountOtp(userId),
          bankName: 'Techcombank',
          accountNumber: '9876543210',
          accountHolder: 'NGUYEN VAN DUC',
        },
        context,
      ),
      'LANDLORD_SUSPENDED',
    );

    await expectAppError(
      updateMyBankAccount(
        userId,
        account.id,
        { otpCode: await createBankAccountOtp(userId), accountNumber: '111222333' },
        context,
      ),
      'LANDLORD_SUSPENDED',
    );

    await expectAppError(
      deactivateMyBankAccount(userId, account.id, await createBankAccountOtp(userId), context),
      'LANDLORD_SUSPENDED',
    );
  });
});

describe('identity service extras', () => {
  it('rejects an invalid id card number and identical photos before storage', async () => {
    const userId = await createUser(sequelize);
    const front = await createMedia(userId);
    const back = await createMedia(userId);

    await expectAppError(
      upsertMyIdentity(
        userId,
        { idCardNumber: '123', idCardFrontMediaId: front, idCardBackMediaId: back },
        context,
      ),
      'VALIDATION_ERROR',
    );

    await expectAppError(
      upsertMyIdentity(
        userId,
        {
          idCardNumber: '079203001234',
          idCardFrontMediaId: front,
          idCardBackMediaId: front,
        },
        context,
      ),
      'VALIDATION_ERROR',
    );
  });

  it('returns an empty identity view when nothing was submitted', async () => {
    const userId = await createUser(sequelize);

    const identity = await getMyIdentity(userId);

    expect(identity).toMatchObject({
      userId,
      idCardNumberMasked: null,
      idCardNumberLast3: null,
      isComplete: false,
    });
  });

  it('marks replaced id card photos for deletion', async () => {
    const userId = await createUser(sequelize);
    const first = await createIdentity(userId);
    const newFront = await createMedia(userId);
    const newBack = await createMedia(userId);

    const updated = await upsertMyIdentity(
      userId,
      {
        idCardNumber: '079203001234',
        idCardFrontMediaId: newFront,
        idCardBackMediaId: newBack,
      },
      context,
    );

    const stale = await sequelize.query<{ status: string }>(
      'SELECT status FROM media_assets WHERE id IN (?, ?) ORDER BY id',
      {
        replacements: [first.idCardFrontMediaId, first.idCardBackMediaId],
        type: QueryTypes.SELECT,
      },
    );

    expect(updated.idCardFrontMediaId).toBe(newFront);
    expect(stale.map((media) => media.status)).toEqual([
      'delete_pending',
      'delete_pending',
    ]);
  });

  it('reads a legacy plaintext id card number', async () => {
    const userId = await createUser(sequelize);
    await insertRow(sequelize, 'user_identities', {
      userId,
      idCardNumber: '079203001234',
      idCardHash: null,
    });

    const identity = await getMyIdentity(userId);

    expect(identity.idCardNumberMasked).toBe('*********234');
    expect(identity.idCardNumberLast3).toBe('234');
    expect(identity.isComplete).toBe(false);
  });

  const identityFieldChanges: Array<Partial<UpsertIdentityInput>> = [
    { idCardIssuedDate: '2020-01-02' },
    { idCardIssuedPlace: 'Ha Noi' },
    { dateOfBirth: '1990-05-06' },
    { gender: 'male' },
    { hometown: 'Hai Phong' },
    { permanentAddress: '123 Duong ABC' },
  ];

  it.each(identityFieldChanges)(
    'keeps approval when an identity detail changes: %o',
    async (patch) => {
      const userId = await createApprovedLandlord();
      const identity = await getMyIdentity(userId);

      await upsertMyIdentity(
        userId,
        {
          idCardNumber: '079203001234',
          idCardFrontMediaId: identity.idCardFrontMediaId as number,
          idCardBackMediaId: identity.idCardBackMediaId as number,
          idCardIssuedDate: identity.idCardIssuedDate,
          idCardIssuedPlace: identity.idCardIssuedPlace,
          dateOfBirth: identity.dateOfBirth,
          gender: identity.gender,
          hometown: identity.hometown,
          permanentAddress: identity.permanentAddress,
          ...patch,
        },
        context,
      );

      const profile = await rawRow<{ kycStatus: string }>(
        'SELECT kycStatus FROM landlord_profiles WHERE userId = ?',
        [userId],
      );

      expect(profile?.kycStatus).toBe('approved');
    },
  );
});

describe('landlord application service extras', () => {
  it('falls back to the account name and blocks duplicate submissions', async () => {
    const userId = await createUser(sequelize, { fullName: 'Nguyen Van Fallback' });
    await createRoleAssignment(sequelize, {
      userId,
      roleId: await findRoleId(sequelize, 'landlord'),
      scopeType: 'self',
    });
    await createIdentity(userId);
    const adminId = await createUser(sequelize);

    const submitted = await submitLandlordApplication(userId, {}, context);
    expect(submitted.displayName).toBe('Nguyen Van Fallback');

    await expectAppError(
      submitLandlordApplication(userId, {}, context),
      'LANDLORD_APPLICATION_EXISTS',
    );

    await approveLandlordApplication(adminId, userId, context);

    await expectAppError(
      submitLandlordApplication(userId, {}, context),
      'LANDLORD_APPLICATION_EXISTS',
    );
  });
});

describe('landlord profile service', () => {
  it('returns no profile before an application exists', async () => {
    const userId = await createUser(sequelize);

    const result = await getMyLandlordProfile(userId);

    expect(result.profile).toBeNull();
  });

  it('requires an existing profile and blocks suspended landlords', async () => {
    const withoutProfile = await createUser(sequelize);
    await expectAppError(
      updateMyLandlordProfile(withoutProfile, { displayName: 'X' }, context),
      'LANDLORD_APPLICATION_NOT_FOUND',
    );

    const userId = await createUser(sequelize);
    await insertRow(sequelize, 'landlord_profiles', {
      userId,
      displayName: 'Suspended',
      kycStatus: 'suspended',
    });

    await expectAppError(
      updateMyLandlordProfile(userId, { displayName: 'X' }, context),
      'LANDLORD_SUSPENDED',
    );
  });

  it('keeps approval when the submitted values do not change', async () => {
    const userId = await createApprovedLandlord();

    const result = await updateMyLandlordProfile(
      userId,
      { displayName: 'Test Landlord', taxCode: null },
      context,
    );

    expect(result.kycStatus).toBe('approved');
  });

  it('keeps approval and published houses when profile details change', async () => {
    const userId = await createApprovedLandlord();
    const houseId = await createHouse(sequelize, userId, { listingStatus: 'published' });

    const result = await updateMyLandlordProfile(
      userId,
      { displayName: 'New House Name' },
      context,
    );

    const house = await rawRow<{ listingStatus: string }>(
      'SELECT listingStatus FROM houses WHERE id = ?',
      [houseId],
    );

    expect(result.kycStatus).toBe('approved');
    expect(result.displayName).toBe('New House Name');
    expect(house?.listingStatus).toBe('published');
  });

  it('maps a duplicate tax code to a conflict', async () => {
    const first = await createApprovedLandlord('079203001234');
    await sequelize.query('UPDATE landlord_profiles SET taxCode = ? WHERE userId = ?', {
      replacements: ['1234567890', first],
      type: QueryTypes.UPDATE,
    });
    const second = await createApprovedLandlord('079203009999');

    await expectAppError(
      updateMyLandlordProfile(second, { taxCode: '1234567890' }, context),
      'DUPLICATE_RESOURCE',
    );
  });
});

describe('landlord access gate', () => {
  it('enforces the KYC state for landlord-only writes', async () => {
    const missing = await createUser(sequelize);
    await expectAppError(assertLandlordApproved(missing), 'LANDLORD_KYC_REQUIRED');

    for (const kycStatus of ['pending', 'rejected'] as const) {
      const userId = await createUser(sequelize);
      await insertRow(sequelize, 'landlord_profiles', {
        userId,
        displayName: kycStatus,
        kycStatus,
      });
      await expectAppError(assertLandlordApproved(userId), 'LANDLORD_KYC_REQUIRED');
    }

    const suspended = await createUser(sequelize);
    await insertRow(sequelize, 'landlord_profiles', {
      userId: suspended,
      displayName: 'Suspended',
      kycStatus: 'suspended',
    });
    await expectAppError(assertLandlordApproved(suspended), 'LANDLORD_SUSPENDED');

    const approved = await createUser(sequelize);
    await insertRow(sequelize, 'landlord_profiles', {
      userId: approved,
      displayName: 'Approved',
      kycStatus: 'approved',
    });
    await expect(assertLandlordApproved(approved)).resolves.toMatchObject({
      userId: approved,
      kycStatus: 'approved',
    });
  });

  it('reports approval state for the catalog gate', async () => {
    const approved = await createUser(sequelize);
    await insertRow(sequelize, 'landlord_profiles', {
      userId: approved,
      displayName: 'Approved',
      kycStatus: 'approved',
    });
    const pending = await createUser(sequelize);
    await insertRow(sequelize, 'landlord_profiles', {
      userId: pending,
      displayName: 'Pending',
      kycStatus: 'pending',
    });
    const missing = await createUser(sequelize);

    expect(await isLandlordApproved(approved)).toBe(true);
    expect(await isLandlordApproved(pending)).toBe(false);
    expect(await isLandlordApproved(missing)).toBe(false);
  });
});

describe('admin landlord service extras', () => {
  it('lists applications with search, status filters and identity summaries', async () => {
    const pending = await createUser(sequelize, { fullName: 'Nguyen Van Pending' });
    await createIdentity(pending);
    await insertRow(sequelize, 'landlord_profiles', {
      userId: pending,
      displayName: 'Pending landlord',
      kycStatus: 'pending',
    });

    const approved = await createUser(sequelize, { fullName: 'Tran Thi Approved' });
    await insertRow(sequelize, 'landlord_profiles', {
      userId: approved,
      displayName: 'Approved landlord',
      kycStatus: 'approved',
    });

    const all = await listLandlordApplications({ page: 1, limit: 20 });
    expect(all.total).toBe(2);
    expect(all.items.map((item) => item.userId)).toEqual(
      expect.arrayContaining([pending, approved]),
    );
    expect(all.items.find((item) => item.userId === pending)?.identity.isComplete).toBe(
      true,
    );
    expect(all.items.find((item) => item.userId === approved)?.identity.isComplete).toBe(
      false,
    );

    const filtered = await listLandlordApplications({
      page: 1,
      limit: 20,
      kycStatus: 'pending',
    });
    expect(filtered.items.map((item) => item.userId)).toEqual([pending]);

    const searched = await listLandlordApplications({
      page: 1,
      limit: 20,
      search: 'Tran Thi',
    });
    expect(searched.items.map((item) => item.userId)).toEqual([approved]);
  });

  it('returns detail and rejects an unknown application', async () => {
    const userId = await createUser(sequelize);
    await createIdentity(userId);
    await insertRow(sequelize, 'landlord_profiles', {
      userId,
      displayName: 'Detail Landlord',
      kycStatus: 'pending',
    });

    const detail = await getLandlordApplicationDetail(userId);
    expect(detail.profile.kycStatus).toBe('pending');
    expect(detail.identity.isComplete).toBe(true);
    expect(detail.identity.media.front).toMatchObject({ url: null, expiresAt: null });

    const noIdentity = await createUser(sequelize);
    await insertRow(sequelize, 'landlord_profiles', {
      userId: noIdentity,
      displayName: 'No identity',
      kycStatus: 'pending',
    });

    const bare = await getLandlordApplicationDetail(noIdentity);
    expect(bare.identity).toMatchObject({
      idCardNumberMasked: null,
      isComplete: false,
      media: {
        front: { mediaId: null, url: null, expiresAt: null },
        back: { mediaId: null, url: null, expiresAt: null },
      },
    });

    await expectAppError(
      getLandlordApplicationDetail(999999),
      'LANDLORD_APPLICATION_NOT_FOUND',
    );
  });

  it('rejects approvals for unknown users or missing profiles', async () => {
    const adminId = await createUser(sequelize);

    await expectAppError(
      approveLandlordApplication(adminId, 999998, context),
      'USER_NOT_FOUND',
    );

    const userWithoutProfile = await createUser(sequelize);
    await expectAppError(
      approveLandlordApplication(adminId, userWithoutProfile, context),
      'LANDLORD_APPLICATION_NOT_FOUND',
    );
  });

  it('blocks approval when the identity is incomplete', async () => {
    const adminId = await createUser(sequelize);
    const userId = await createUser(sequelize);
    await insertRow(sequelize, 'landlord_profiles', {
      userId,
      displayName: 'No docs',
      kycStatus: 'pending',
    });

    await expectAppError(
      approveLandlordApplication(adminId, userId, context),
      'IDENTITY_INCOMPLETE',
    );
  });

  it('rejects invalid reject, suspend and reinstate transitions', async () => {
    const adminId = await createUser(sequelize);
    const approved = await createApprovedLandlord();

    await expectAppError(
      rejectLandlordApplication(adminId, approved, 'late', context),
      'LANDLORD_KYC_INVALID_STATE',
    );
    await expectAppError(
      reinstateLandlord(adminId, approved, context),
      'LANDLORD_KYC_INVALID_STATE',
    );

    const pending = await createUser(sequelize);
    await insertRow(sequelize, 'landlord_profiles', {
      userId: pending,
      displayName: 'Pending',
      kycStatus: 'pending',
    });
    await expectAppError(
      suspendLandlord(adminId, pending, 'nope', context),
      'LANDLORD_KYC_INVALID_STATE',
    );
  });

  it('reinstates a suspended landlord and re-assigns the role', async () => {
    const adminId = await createUser(sequelize);
    const userId = await createUser(sequelize);
    await createIdentity(userId);
    await insertRow(sequelize, 'landlord_profiles', {
      userId,
      displayName: 'Suspended',
      kycStatus: 'suspended',
    });

    const detail = await reinstateLandlord(adminId, userId, context);

    const role = await rawRow<{ name: string }>(
      `SELECT r.name FROM user_roles ur
         JOIN roles r ON r.id = ur.roleId
        WHERE ur.userId = ? AND ur.revokedAt IS NULL`,
      [userId],
    );

    expect(detail.profile.kycStatus).toBe('approved');
    expect(role?.name).toBe('landlord');
  });

  it('updates commission within range and rejects invalid values', async () => {
    const adminId = await createUser(sequelize);
    const userId = await createApprovedLandlord();

    const updated = await updateLandlordCommission(adminId, userId, '12.5', context);
    expect(updated.profile.commissionPercent).toBe('12.50');

    const cleared = await updateLandlordCommission(adminId, userId, null, context);
    expect(cleared.profile.commissionPercent).toBeNull();

    await expectAppError(
      updateLandlordCommission(adminId, userId, '101', context),
      'COMMISSION_OUT_OF_RANGE',
    );
    await expectAppError(
      updateLandlordCommission(adminId, userId, 'not-a-number', context),
      'COMMISSION_OUT_OF_RANGE',
    );
  });
});

describe('bank account service extras', () => {
  it('requires an approved landlord, verified phone and a usable OTP', async () => {
    const input = {
      otpCode: '123456',
      bankName: 'Vietcombank',
      accountNumber: '0123456789',
      accountHolder: 'NGUYEN VAN DUC',
    };

    const plain = await createUser(sequelize);
    await expectAppError(
      createMyBankAccount(plain, input, context),
      'LANDLORD_KYC_REQUIRED',
    );

    const unverified = await createApprovedLandlord('079203001111');
    await updateRow(sequelize, 'users', unverified, { phoneVerifiedAt: null });
    await expectAppError(
      createMyBankAccount(unverified, input, context),
      'PHONE_NOT_VERIFIED',
    );

    const noOtp = await createApprovedLandlord('079203002222');
    await expectAppError(
      createMyBankAccount(noOtp, input, context),
      'OTP_INVALID',
    );
  });

  it('validates bank fields before any write', async () => {
    const userId = await createUser(sequelize);
    const base = {
      otpCode: '123456',
      bankName: 'Vietcombank',
      accountNumber: '0123456789',
      accountHolder: 'NGUYEN VAN DUC',
    };

    await expectAppError(
      createMyBankAccount(userId, { ...base, bankName: '' }, context),
      'VALIDATION_ERROR',
    );
    await expectAppError(
      createMyBankAccount(userId, { ...base, accountNumber: '123' }, context),
      'VALIDATION_ERROR',
    );
    await expectAppError(
      createMyBankAccount(userId, { ...base, accountHolder: '@@@' }, context),
      'VALIDATION_ERROR',
    );
  });

  it('rejects operations on an account the landlord does not own', async () => {
    const userId = await createApprovedLandlord();

    await expectAppError(
      updateMyBankAccount(
        userId,
        999999,
        { otpCode: '123456', accountHolder: 'X' },
        context,
      ),
      'BANK_ACCOUNT_NOT_FOUND',
    );
    await expectAppError(
      setDefaultBankAccount(userId, 999999, '123456', context),
      'BANK_ACCOUNT_NOT_FOUND',
    );
    await expectAppError(
      deactivateMyBankAccount(userId, 999999, '123456', context),
      'BANK_ACCOUNT_NOT_FOUND',
    );
  });

  it('updates account identity and swaps the QR image', async () => {
    const userId = await createApprovedLandlord();
    const account = await createMyBankAccount(
      userId,
      {
        otpCode: await createBankAccountOtp(userId),
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'NGUYEN VAN DUC',
      },
      context,
    );
    const qr = await createMedia(userId, 'bank_qr');

    const updated = await updateMyBankAccount(
      userId,
      account.id,
      {
        otpCode: await createBankAccountOtp(userId),
        accountNumber: '1112223334',
        bankBin: '970436',
        qrCodeMediaId: qr,
      },
      context,
    );

    expect(updated.accountNumberMasked).toBe('******3334');
    expect(updated.bankBin).toBe('970436');
    expect(updated.qrCodeMediaId).toBe(qr);

    const cleared = await updateMyBankAccount(
      userId,
      account.id,
      { otpCode: await createBankAccountOtp(userId), qrCodeMediaId: null },
      context,
    );

    const qrRow = await rawRow<{ status: string }>(
      'SELECT status FROM media_assets WHERE id = ?',
      [qr],
    );

    expect(cleared.qrCodeMediaId).toBeNull();
    expect(qrRow?.status).toBe('delete_pending');
  });

  it('rejects changing an account number to one already used', async () => {
    const userId = await createApprovedLandlord();
    await createMyBankAccount(
      userId,
      {
        otpCode: await createBankAccountOtp(userId),
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'NGUYEN VAN DUC',
      },
      context,
    );
    const second = await createMyBankAccount(
      userId,
      {
        otpCode: await createBankAccountOtp(userId),
        bankName: 'Vietcombank',
        accountNumber: '9876543210',
        accountHolder: 'NGUYEN VAN DUC',
      },
      context,
    );

    await expectAppError(
      updateMyBankAccount(
        userId,
        second.id,
        { otpCode: await createBankAccountOtp(userId), accountNumber: '0123456789' },
        context,
      ),
      'BANK_ACCOUNT_DUPLICATE',
    );
  });

  it('keeps the OTP usable after the account update fails', async () => {
    const userId = await createApprovedLandlord();
    await createMyBankAccount(
      userId,
      {
        otpCode: await createBankAccountOtp(userId),
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'NGUYEN VAN DUC',
      },
      context,
    );
    const second = await createMyBankAccount(
      userId,
      {
        otpCode: await createBankAccountOtp(userId),
        bankName: 'Vietcombank',
        accountNumber: '9876543210',
        accountHolder: 'NGUYEN VAN DUC',
      },
      context,
    );
    const otpCode = await createBankAccountOtp(userId, '654321');

    await expectAppError(
      updateMyBankAccount(
        userId,
        second.id,
        { otpCode, accountNumber: '0123456789' },
        context,
      ),
      'BANK_ACCOUNT_DUPLICATE',
    );

    const updated = await updateMyBankAccount(
      userId,
      second.id,
      { otpCode, accountNumber: '1112223334' },
      context,
    );

    expect(updated.accountNumberMasked).toBe('******3334');
  });

  it('rejects setting an inactive account as default and no-ops repeat deactivation', async () => {
    const userId = await createApprovedLandlord();
    const account = await createMyBankAccount(
      userId,
      {
        otpCode: await createBankAccountOtp(userId),
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'NGUYEN VAN DUC',
      },
      context,
    );

    await deactivateMyBankAccount(
      userId,
      account.id,
      await createBankAccountOtp(userId),
      context,
    );

    await expectAppError(
      setDefaultBankAccount(
        userId,
        account.id,
        await createBankAccountOtp(userId),
        context,
      ),
      'BANK_ACCOUNT_NOT_FOUND',
    );

    const again = await deactivateMyBankAccount(
      userId,
      account.id,
      await createBankAccountOtp(userId),
      context,
    );

    expect(again.isActive).toBe(false);
  });
});
