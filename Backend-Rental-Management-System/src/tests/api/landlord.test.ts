import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { sequelize } from '../../config/database';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import {
  createRoleAssignment,
  createUser,
  findRoleId,
  insertRow,
  nextSequence,
  toE164Phone,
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
    roleId: await findRoleId(sequelize, 'tenant'),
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
