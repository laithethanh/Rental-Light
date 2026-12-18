import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { sequelize } from '../../config/database';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createRoleAssignment,
  createUser,
  findRoleId,
  insertRow,
  nextSequence,
  toE164Phone,
  updateRow,
} from '../helpers/factories';
import { bearer, createApiClient, loginAs } from '../helpers/http';
import { createTestOtp } from '../helpers/otp';

const otpMocks = vi.hoisted(() => ({ sendOtpEmail: vi.fn(), sendOtpSms: vi.fn() }));
vi.mock('../../services/email/email.service', () => ({ sendOtpEmail: otpMocks.sendOtpEmail }));
vi.mock('../../services/sms/sms.service', () => ({ sendOtpSms: otpMocks.sendOtpSms }));

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

const createMedia = (userId: number, purpose: 'kyc' | 'bank_qr' = 'kyc') => {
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

const makeUser = async (phone: string): Promise<number> => {
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
  });
  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, 'landlord'),
    scopeType: 'self',
  });
  return userId;
};

const makeAdmin = async (phone: string): Promise<number> => {
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
  });
  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, 'admin'),
    scopeType: 'platform',
  });
  return userId;
};

const makeApprovedLandlord = async (phone: string): Promise<number> => {
  const userId = await makeUser(phone);
  await insertRow(sequelize, 'landlord_profiles', {
    userId,
    displayName: `Landlord ${phone}`,
    kycStatus: 'approved',
  });
  return userId;
};

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase(sequelize);
  otpMocks.sendOtpEmail.mockReset().mockResolvedValue(undefined);
  otpMocks.sendOtpSms.mockReset().mockResolvedValue(undefined);
});

afterAll(async () => {
  await sequelize.close();
});

describe('landlord onboarding API', () => {
  it('runs identity, application, admin approval and bank account flows', async () => {
    const phone = '0914000001';
    const userId = await makeUser(phone);
    const front = await createMedia(userId);
    const back = await createMedia(userId);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const identityResponse = await agent
      .put('/api/me/identity')
      .set('Authorization', bearer(accessToken))
      .send({
        idCardNumber: '079 203 001234',
        idCardFrontMediaId: front,
        idCardBackMediaId: back,
      })
      .expect(200);

    expect(identityResponse.body.data.identity).toMatchObject({
      idCardNumberMasked: '*********234',
      isComplete: true,
    });

    const applicationResponse = await agent
      .post('/api/landlord/applications')
      .set('Authorization', bearer(accessToken))
      .send({ displayName: 'Nhà trọ Minh Anh' })
      .expect(201);

    expect(applicationResponse.body.data.profile.kycStatus).toBe('pending');

    const adminPhone = '0914000002';
    await makeAdmin(adminPhone);
    const admin = await loginAs(adminPhone, PASSWORD);

    const listResponse = await admin.agent
      .get('/api/admin/landlord-applications?kycStatus=pending')
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);

    expect(listResponse.body.data).toHaveLength(1);
    expect(listResponse.body.data[0]).toMatchObject({ userId, kycStatus: 'pending' });

    const detailResponse = await admin.agent
      .get(`/api/admin/landlord-applications/${userId}`)
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);

    expect(detailResponse.body.data.identity).toMatchObject({
      idCardNumberMasked: '*********234',
      isComplete: true,
    });

    await admin.agent
      .post(`/api/admin/landlord-applications/${userId}/approve`)
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);

    const profileResponse = await agent
      .get('/api/landlord/profile')
      .set('Authorization', bearer(accessToken))
      .expect(200);

    expect(profileResponse.body.data.profile.kycStatus).toBe('approved');

    const otpRequest = await agent
      .post('/api/me/bank-accounts/change-otp')
      .set('Authorization', bearer(accessToken))
      .expect(200);
    expect(otpRequest.body.data).toMatchObject({ channel: 'sms' });
    const createOtpCode = String(otpMocks.sendOtpSms.mock.calls.at(-1)?.[1]);

    const qr = await createMedia(userId, 'bank_qr');
    const bankResponse = await agent
      .post('/api/me/bank-accounts')
      .set('Authorization', bearer(accessToken))
      .send({
        otpCode: createOtpCode,
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'Nguyễn Văn Đức',
        qrCodeMediaId: qr,
      })
      .expect(201);

    expect(bankResponse.body.data.account).toMatchObject({
      accountNumberMasked: '******6789',
      accountHolder: 'NGUYEN VAN DUC',
      isDefault: true,
    });

    const accountId = bankResponse.body.data.account.id as number;

    const listAccounts = await agent
      .get('/api/me/bank-accounts')
      .set('Authorization', bearer(accessToken))
      .expect(200);

    expect(listAccounts.body.data.accounts).toHaveLength(1);

    await agent
      .put(`/api/me/bank-accounts/${accountId}/default`)
      .set('Authorization', bearer(accessToken))
      .send({ otpCode: await seedBankAccountOtp(userId, phone) })
      .expect(200);

    await agent
      .delete(`/api/me/bank-accounts/${accountId}`)
      .set('Authorization', bearer(accessToken))
      .send({ otpCode: await seedBankAccountOtp(userId, phone) })
      .expect(204);

    const accountsAfterDeactivation = await agent
      .get('/api/me/bank-accounts')
      .set('Authorization', bearer(accessToken))
      .expect(200);
    expect(accountsAfterDeactivation.body.data.accounts).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: accountId, isActive: false })]),
    );
  });

  it('rejects bank account creation before KYC approval', async () => {
    const phone = '0914000003';
    const userId = await makeUser(phone);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .post('/api/me/bank-accounts')
      .set('Authorization', bearer(accessToken))
      .send({
        otpCode: await seedBankAccountOtp(userId, phone),
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'NGUYEN VAN DUC',
      })
      .expect(403);

    expect(response.body.code).toBe('LANDLORD_KYC_REQUIRED');
  });

  it('forbids admin endpoints to non admin users', async () => {
    const phone = '0914000004';
    await makeUser(phone);
    const { accessToken } = await loginAs(phone, PASSWORD);

    const response = await createApiClient()
      .get('/api/admin/landlord-applications')
      .set('Authorization', bearer(accessToken))
      .expect(403);

    expect(response.body.code).toBe('FORBIDDEN');
  });

  it('rejects a tax code already used by another landlord', async () => {
    const firstUserId = await makeUser('0914000007');
    await insertRow(sequelize, 'landlord_profiles', {
      userId: firstUserId,
      displayName: 'Chủ trọ thứ nhất',
      taxCode: '1234567890',
      kycStatus: 'approved',
    });

    const phone = '0914000008';
    const userId = await makeUser(phone);
    const front = await createMedia(userId);
    const back = await createMedia(userId);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    await agent
      .put('/api/me/identity')
      .set('Authorization', bearer(accessToken))
      .send({ idCardNumber: '079203001236', idCardFrontMediaId: front, idCardBackMediaId: back })
      .expect(200);

    const response = await agent
      .post('/api/landlord/applications')
      .set('Authorization', bearer(accessToken))
      .send({ displayName: 'Chủ trọ thứ hai', taxCode: '1234567890' })
      .expect(409);

    expect(response.body.code).toBe('DUPLICATE_RESOURCE');
  });

  it('suspends an approved landlord and blocks bank account writes', async () => {
    const phone = '0914000005';
    const userId = await makeUser(phone);
    const front = await createMedia(userId);
    const back = await createMedia(userId);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    await agent
      .put('/api/me/identity')
      .set('Authorization', bearer(accessToken))
      .send({ idCardNumber: '079203001235', idCardFrontMediaId: front, idCardBackMediaId: back })
      .expect(200);

    await agent
      .post('/api/landlord/applications')
      .set('Authorization', bearer(accessToken))
      .send({ displayName: 'Nhà trọ Bình Minh' })
      .expect(201);

    const adminPhone = '0914000006';
    await makeAdmin(adminPhone);
    const admin = await loginAs(adminPhone, PASSWORD);

    await admin.agent
      .post(`/api/admin/landlord-applications/${userId}/approve`)
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);

    await admin.agent
      .post(`/api/admin/landlords/${userId}/suspend`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ reason: 'Vi phạm quy định' })
      .expect(200);

    const response = await agent
      .post('/api/me/bank-accounts')
      .set('Authorization', bearer(accessToken))
      .send({
        otpCode: await seedBankAccountOtp(userId, phone),
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'NGUYEN VAN DUC',
      })
      .expect(403);

    expect(response.body.code).toBe('LANDLORD_SUSPENDED');
  });
});

const seedBankAccountOtp = async (userId: number, phone: string): Promise<string> => {
  const code = '246810';
  await createTestOtp({
    userId,
    target: toE164Phone(phone),
    channel: 'sms',
    purpose: 'bank_account_change',
    code,
  });
  return code;
};

describe('landlord identity API', () => {
  it('returns an empty identity and rejects malformed submissions', async () => {
    const phone = '0915000001';
    const userId = await makeUser(phone);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const empty = await agent
      .get('/api/me/identity')
      .set('Authorization', bearer(accessToken))
      .expect(200);

    expect(empty.body.data.identity).toMatchObject({
      userId,
      isComplete: false,
      idCardNumberMasked: null,
    });

    await agent
      .put('/api/me/identity')
      .set('Authorization', bearer(accessToken))
      .send({
        idCardNumber: '123',
        idCardFrontMediaId: await createMedia(userId),
        idCardBackMediaId: await createMedia(userId),
      })
      .expect(400);

    const sameMedia = await createMedia(userId);
    const response = await agent
      .put('/api/me/identity')
      .set('Authorization', bearer(accessToken))
      .send({
        idCardNumber: '079203001234',
        idCardFrontMediaId: sameMedia,
        idCardBackMediaId: sameMedia,
      })
      .expect(400);

    expect(response.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('landlord application API', () => {
  it('reports a missing profile and requires identity before applying', async () => {
    const phone = '0915000002';
    await makeUser(phone);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const profile = await agent
      .get('/api/landlord/profile')
      .set('Authorization', bearer(accessToken))
      .expect(200);
    expect(profile.body.data.profile).toBeNull();

    const apply = await agent
      .post('/api/landlord/applications')
      .set('Authorization', bearer(accessToken))
      .send({ displayName: 'Nha tro A' })
      .expect(422);
    expect(apply.body.code).toBe('IDENTITY_INCOMPLETE');

    const patch = await agent
      .patch('/api/landlord/profile')
      .set('Authorization', bearer(accessToken))
      .send({ displayName: 'Nha tro A' })
      .expect(404);
    expect(patch.body.code).toBe('LANDLORD_APPLICATION_NOT_FOUND');

    await agent
      .patch('/api/landlord/profile')
      .set('Authorization', bearer(accessToken))
      .send({})
      .expect(400);
  });

  it('keeps an approved profile and published house when its display name changes', async () => {
    const phone = '0915000003';
    const userId = await makeApprovedLandlord(phone);
    const houseId = await createHouse(sequelize, userId, { listingStatus: 'published' });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .patch('/api/landlord/profile')
      .set('Authorization', bearer(accessToken))
      .send({ displayName: 'Nha tro Doi Ten' })
      .expect(200);

    expect(response.body.data.profile.kycStatus).toBe('approved');

    const house = await sequelize.query<{ listingStatus: string }>(
      'SELECT listingStatus FROM houses WHERE id = ?',
      { replacements: [houseId], type: QueryTypes.SELECT },
    );
    expect(house[0]?.listingStatus).toBe('published');
  });

  it('forbids profile updates for a suspended landlord', async () => {
    const phone = '0915000004';
    const userId = await makeUser(phone);
    await insertRow(sequelize, 'landlord_profiles', {
      userId,
      displayName: 'Suspended',
      kycStatus: 'suspended',
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .patch('/api/landlord/profile')
      .set('Authorization', bearer(accessToken))
      .send({ displayName: 'Khong duoc doi' })
      .expect(403);

    expect(response.body.code).toBe('LANDLORD_SUSPENDED');
  });
});

describe('bank account API', () => {
  it('requires KYC approval and a verified phone before issuing OTPs', async () => {
    const phone = '0915000005';
    await makeUser(phone);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const list = await agent
      .get('/api/me/bank-accounts')
      .set('Authorization', bearer(accessToken))
      .expect(200);
    expect(list.body.data.accounts).toEqual([]);

    const otp = await agent
      .post('/api/me/bank-accounts/change-otp')
      .set('Authorization', bearer(accessToken))
      .expect(403);
    expect(otp.body.code).toBe('LANDLORD_KYC_REQUIRED');

    const unverifiedPhone = '0915000006';
    const unverifiedId = await makeApprovedLandlord(unverifiedPhone);
    await updateRow(sequelize, 'users', unverifiedId, { phoneVerifiedAt: null });
    const unverified = await loginAs(unverifiedPhone, PASSWORD);

    const blocked = await unverified.agent
      .post('/api/me/bank-accounts/change-otp')
      .set('Authorization', bearer(unverified.accessToken))
      .expect(422);
    expect(blocked.body.code).toBe('PHONE_NOT_VERIFIED');
  });

  it('creates, updates and clears the QR code of a bank account', async () => {
    const phone = '0915000007';
    const userId = await makeApprovedLandlord(phone);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const created = await agent
      .post('/api/me/bank-accounts')
      .set('Authorization', bearer(accessToken))
      .send({
        otpCode: await seedBankAccountOtp(userId, phone),
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'Nguyen Van Duc',
      })
      .expect(201);
    const accountId = created.body.data.account.id as number;

    const qr = await createMedia(userId, 'bank_qr');
    const updated = await agent
      .patch(`/api/me/bank-accounts/${accountId}`)
      .set('Authorization', bearer(accessToken))
      .send({
        otpCode: await seedBankAccountOtp(userId, phone),
        accountNumber: '1112223334',
        qrCodeMediaId: qr,
      })
      .expect(200);

    expect(updated.body.data.account).toMatchObject({
      accountNumberMasked: '******3334',
      qrCodeMediaId: qr,
    });

    const cleared = await agent
      .patch(`/api/me/bank-accounts/${accountId}`)
      .set('Authorization', bearer(accessToken))
      .send({
        otpCode: await seedBankAccountOtp(userId, phone),
        qrCodeMediaId: null,
      })
      .expect(200);
    expect(cleared.body.data.account.qrCodeMediaId).toBeNull();

    await agent
      .patch(`/api/me/bank-accounts/${accountId}`)
      .set('Authorization', bearer(accessToken))
      .send({ otpCode: await seedBankAccountOtp(userId, phone) })
      .expect(400);
  });

  it('returns not found for foreign accounts and rejects a wrong OTP', async () => {
    const phone = '0915000008';
    const userId = await makeApprovedLandlord(phone);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    await agent
      .patch('/api/me/bank-accounts/999999')
      .set('Authorization', bearer(accessToken))
      .send({ otpCode: '123456', accountHolder: 'NGUYEN VAN DUC' })
      .expect(404);

    await agent
      .delete('/api/me/bank-accounts/999999')
      .set('Authorization', bearer(accessToken))
      .send({ otpCode: '123456' })
      .expect(404);

    await agent
      .put('/api/me/bank-accounts/999999/default')
      .set('Authorization', bearer(accessToken))
      .send({ otpCode: '123456' })
      .expect(404);

    const created = await agent
      .post('/api/me/bank-accounts')
      .set('Authorization', bearer(accessToken))
      .send({
        otpCode: await seedBankAccountOtp(userId, phone),
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolder: 'NGUYEN VAN DUC',
      })
      .expect(201);
    const accountId = created.body.data.account.id as number;

    await seedBankAccountOtp(userId, phone);
    const badOtp = await agent
      .patch(`/api/me/bank-accounts/${accountId}`)
      .set('Authorization', bearer(accessToken))
      .send({ otpCode: '000000', accountNumber: '999888777' })
      .expect(422);
    expect(badOtp.body.code).toBe('OTP_INVALID');
  });
});

describe('admin landlord application API', () => {
  it('lists, rejects and reinstates applications', async () => {
    const adminPhone = '0915000009';
    await makeAdmin(adminPhone);
    const admin = await loginAs(adminPhone, PASSWORD);

    const pendingPhone = '0915000010';
    const pendingId = await makeUser(pendingPhone);
    await updateRow(sequelize, 'users', pendingId, { fullName: 'Nguyen Van Pending' });
    await insertRow(sequelize, 'landlord_profiles', {
      userId: pendingId,
      displayName: 'Pending',
      kycStatus: 'pending',
    });

    const list = await admin.agent
      .get('/api/admin/landlord-applications?kycStatus=pending&search=Nguyen')
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);
    expect(list.body.data.map((item: { userId: number }) => item.userId)).toEqual([
      pendingId,
    ]);

    const detail = await admin.agent
      .get(`/api/admin/landlord-applications/${pendingId}`)
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);
    expect(detail.body.data.profile.kycStatus).toBe('pending');

    const rejected = await admin.agent
      .post(`/api/admin/landlord-applications/${pendingId}/reject`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ reason: 'Anh mo' })
      .expect(200);
    expect(rejected.body.data.profile).toMatchObject({
      kycStatus: 'rejected',
      rejectReason: 'Anh mo',
    });

    const invalidReinstate = await admin.agent
      .post(`/api/admin/landlords/${pendingId}/reinstate`)
      .set('Authorization', bearer(admin.accessToken))
      .expect(409);
    expect(invalidReinstate.body.code).toBe('LANDLORD_KYC_INVALID_STATE');

    const suspendedPhone = '0915000011';
    const suspendedId = await makeUser(suspendedPhone);
    await insertRow(sequelize, 'landlord_profiles', {
      userId: suspendedId,
      displayName: 'Suspended',
      kycStatus: 'suspended',
    });

    const reinstated = await admin.agent
      .post(`/api/admin/landlords/${suspendedId}/reinstate`)
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);
    expect(reinstated.body.data.profile.kycStatus).toBe('approved');
  });

  it('updates commission and validates its range', async () => {
    const adminPhone = '0915000012';
    await makeAdmin(adminPhone);
    const admin = await loginAs(adminPhone, PASSWORD);

    const phone = '0915000013';
    const userId = await makeApprovedLandlord(phone);

    const updated = await admin.agent
      .patch(`/api/admin/landlords/${userId}/commission`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ commissionPercent: 15 })
      .expect(200);
    expect(updated.body.data.profile.commissionPercent).toBe('15.00');

    const cleared = await admin.agent
      .patch(`/api/admin/landlords/${userId}/commission`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ commissionPercent: null })
      .expect(200);
    expect(cleared.body.data.profile.commissionPercent).toBeNull();

    await admin.agent
      .patch(`/api/admin/landlords/${userId}/commission`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ commissionPercent: 150 })
      .expect(400);

    await admin.agent
      .post(`/api/admin/landlord-applications/${userId}/reject`)
      .set('Authorization', bearer(admin.accessToken))
      .send({})
      .expect(400);
  });
});
