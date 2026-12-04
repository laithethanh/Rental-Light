import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { bankAccountCipher, idCardCipher } from '../../config/fieldEncryption';
import {
  approveLandlordApplication,
  rejectLandlordApplication,
  suspendLandlord,
} from '../../services/adminLandlord.service';
import {
  createMyBankAccount,
  deactivateMyBankAccount,
  listMyBankAccounts,
  setDefaultBankAccount,
  updateMyBankAccount,
} from '../../services/bankAccount.service';
import { upsertMyIdentity } from '../../services/identity.service';
import {
  getMyLandlordProfile,
  submitLandlordApplication,
} from '../../services/landlord.service';
import { hashPassword } from '../../services/password.service';
import { sendBankAccountChangeOtp } from '../../services/otp.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createUser,
  insertRow,
  nextSequence,
  updateRow,
} from '../helpers/factories';
import { createTestOtp, getTestOtp } from '../helpers/otp';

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

const createApprovedLandlord = async (): Promise<number> => {
  const userId = await createUser(sequelize, { password: await hashPassword(PASSWORD) });
  await createIdentity(userId);
  await approveProfile(userId);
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

  it('resets an approved landlord profile to pending when identity changes', async () => {
    const userId = await createUser(sequelize);
    await createIdentity(userId);
    await approveProfile(userId);

    await createIdentity(userId, '079203009999');

    const profile = await rawRow<{ kycStatus: string; reviewedAt: Date | null }>(
      'SELECT kycStatus, reviewedAt FROM landlord_profiles WHERE userId = ?',
      [userId],
    );
    const notification = await rawRow<{ title: string }>(
      'SELECT title FROM notifications WHERE userId = ? ORDER BY id DESC LIMIT 1',
      [userId],
    );
    const activity = await rawRow<{ actionType: string }>(
      "SELECT actionType FROM activity_logs WHERE actionType = 'landlord.kyc.reset' LIMIT 1",
    );

    expect(profile?.kycStatus).toBe('pending');
    expect(profile?.reviewedAt).toBeNull();
    expect(notification?.title).toContain('duyệt lại');
    expect(activity?.actionType).toBe('landlord.kyc.reset');
  });

  it('resets approval when any omitted identity detail changes', async () => {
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

    expect(profile?.kycStatus).toBe('pending');
  });
});

describe('landlord application service', () => {
  it('requires a verified phone and a complete identity', async () => {
    const unverified = await createUser(sequelize);
    await updateRow(sequelize, 'users', unverified, { phoneVerifiedAt: null });
    await expectAppError(
      submitLandlordApplication(unverified, {}, context),
      'PHONE_NOT_VERIFIED',
    );

    const noIdentity = await createUser(sequelize);
    await expectAppError(
      submitLandlordApplication(noIdentity, {}, context),
      'IDENTITY_INCOMPLETE',
    );
  });

  it('submits, approves, assigns the landlord role and blocks duplicate approval', async () => {
    const userId = await createUser(sequelize);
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
    expect(role?.name).toBe('landlord_manager');

    await expectAppError(
      approveLandlordApplication(adminId, userId, context),
      'LANDLORD_KYC_INVALID_STATE',
    );
  });

  it('rejects a pending application and allows the user to reapply', async () => {
    const userId = await createUser(sequelize);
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
    const userId = await createUser(sequelize);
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
