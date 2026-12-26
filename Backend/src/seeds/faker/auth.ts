import { createHash } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import Decimal from 'decimal.js';
import {
  DeviceToken,
  LandlordProfile,
  MediaAsset,
  OtpCode,
  RefreshToken,
  Role,
  SecurityEvent,
  Session,
  User,
  UserIdentity,
  UserRole,
  BankAccount,
  sequelize,
} from '../../models';
import { hashPassword } from '../../services/password.service';
import { bankAccountCipher, idCardCipher } from '../../config/fieldEncryption';
import { UPLOAD_POLICIES } from '../../services/uploads/upload.policy';
import {
  type SeedUser,
  chance,
  dateAgo,
  dateAhead,
  dateOnly,
  emailFor,
  faker,
  idCardFor,
  insertRows,
  phoneFor,
  pick,
} from './context';

const DEMO_PASSWORD = 'Demo@12345';
const LANDLORD_COUNT = 40;
const TENANT_COUNT = 600;

export interface MediaPools {
  house: number[];
  room: number[];
  kyc: number[];
  contractPdf: number[];
  maintenance: number[];
  paymentProof: number[];
  meterReading: number[];
  handover: number[];
  chatAttachment: number[];
  avatar: number[];
}

export interface AuthSeedResult {
  users: SeedUser[];
  admins: SeedUser[];
  landlords: SeedUser[];
  tenants: SeedUser[];
  demo: {
    admin: SeedUser;
    landlord: SeedUser;
    tenant: SeedUser;
  };
  roleIds: Record<string, number>;
  media: MediaPools;
  bankAccountByUser: Map<number, number>;
  platformBankAccountId: number;
}

const hex = (value: string): string => createHash('sha256').update(value).digest('hex');

const buildUserRows = (password: string) => {
  const rows: Array<Record<string, unknown>> = [];
  const specs: SeedUser[] = [];

  const pushUser = (
    kind: SeedUser['kind'],
    index: number,
    fullName: string,
    phone: string,
    email: string | null,
    status: SeedUser['status'],
    extra: Record<string, unknown> = {},
  ): void => {
    const createdAt = dateAgo(faker.number.int({ min: 20, max: 720 }));
    rows.push({
      fullName,
      phone,
      email,
      password,
      avatarMediaId: null,
      status,
      phoneVerifiedAt: chance(0.9) ? createdAt : null,
      emailVerifiedAt: email === null ? null : chance(0.8) ? createdAt : null,
      lastLoginAt: chance(0.8) ? dateAgo(faker.number.int({ min: 0, max: 60 })) : null,
      failedLoginCount: status === 'locked' ? 5 : faker.number.int({ min: 0, max: 2 }),
      lockedUntil: status === 'locked' ? dateAhead(30) : null,
      deletedAt: null,
      createdAt,
      updatedAt: dateAgo(faker.number.int({ min: 0, max: 10 })),
      ...extra,
    });
    specs.push({ id: 0, fullName, phone, email, status, kind });
    void index;
  };

  for (let index = 0; index < LANDLORD_COUNT; index += 1) {
    const demo = index === 0;
    const status = index === 2 ? 'locked' : 'active';
    pushUser(
      'landlord',
      index,
      demo ? 'Chủ trọ Demo' : faker.person.fullName(),
      demo ? '+84900000002' : phoneFor(100 + index),
      demo ? 'landlord@demo.rental' : emailFor('landlord', index),
      status,
    );
  }

  for (let index = 0; index < TENANT_COUNT; index += 1) {
    const demo = index === 0;
    pushUser(
      'tenant',
      index,
      demo ? 'Người thuê Demo' : faker.person.fullName(),
      demo ? '+84900000003' : phoneFor(1_000 + index),
      demo ? 'tenant@demo.rental' : emailFor('tenant', index),
      'active',
    );
  }

  return { rows, specs };
};

interface ExistingAdminRow {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  status: string;
}

const loadExistingAdmin = async (): Promise<SeedUser> => {
  const admins = await sequelize.query<ExistingAdminRow>(
    `SELECT u.id, u.fullName, u.phone, u.email, u.status
       FROM users u
       JOIN user_roles ur ON ur.userId = u.id
       JOIN roles r ON r.id = ur.roleId
      WHERE r.name = 'admin' AND ur.revokedAt IS NULL AND (ur.expiresAt IS NULL OR ur.expiresAt > NOW())
      ORDER BY u.id ASC
      LIMIT 1`,
    { type: QueryTypes.SELECT },
  );
  const admin = admins[0];

  if (admin === undefined) {
    throw new Error('Admin account was not found. Run seed:reset before seed:fake.');
  }

  return {
    id: Number(admin.id),
    fullName: admin.fullName,
    phone: admin.phone,
    email: admin.email,
    status: admin.status,
    kind: 'admin',
  };
};

const seedUsers = async (): Promise<SeedUser[]> => {
  const admin = await loadExistingAdmin();
  const password = await hashPassword(DEMO_PASSWORD);
  const { rows, specs } = buildUserRows(password);
  await insertRows(User, rows);

  const dbRows = await sequelize.query<{ id: number; phone: string }>(
    'SELECT id, phone FROM users ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );
  const idByPhone = new Map(dbRows.map((row) => [row.phone, Number(row.id)]));
  const users = specs.map((spec) => {
    const id = idByPhone.get(spec.phone);
    if (id === undefined) {
      throw new Error(`Seeded user ${spec.phone} was not found after insert`);
    }
    return { ...spec, id };
  });

  if (users.length !== specs.length) {
    throw new Error(`Seeded ${users.length} users but expected ${specs.length}`);
  }

  return [admin, ...users];
};

const seedMedia = async (users: SeedUser[]): Promise<MediaPools> => {
  const uploaders = users.filter(
    (user) => user.kind === 'landlord' || user.kind === 'tenant',
  );
  const rows: Array<Record<string, unknown>> = [];
  const pool = {
    house: [] as number[],
    room: [] as number[],
    kyc: [] as number[],
    contractPdf: [] as number[],
    maintenance: [] as number[],
    paymentProof: [] as number[],
    meterReading: [] as number[],
    handover: [] as number[],
    chatAttachment: [] as number[],
    avatar: [] as number[],
  };

  const addMedia = (
    publicId: string,
    purpose: string,
    status: string,
    extra: Record<string, unknown> = {},
  ): void => {
    const raw = purpose === 'contract_pdf' || purpose === 'handover';
    const policy = UPLOAD_POLICIES[purpose as keyof typeof UPLOAD_POLICIES];
    rows.push({
      publicId,
      assetId: null,
      resourceType: raw ? 'raw' : 'image',
      deliveryType: policy?.deliveryType ?? (raw ? 'authenticated' : 'upload'),
      format: raw ? 'pdf' : 'jpg',
      mimeType: raw ? 'application/pdf' : 'image/jpeg',
      bytes: faker.number.int({ min: 20_000, max: 2_000_000 }),
      width: raw ? null : faker.number.int({ min: 640, max: 2400 }),
      height: raw ? null : faker.number.int({ min: 480, max: 1800 }),
      sha256: hex(publicId),
      purpose,
      status,
      uploadedBy: uploaders.length === 0 ? null : pick(uploaders).id,
      errorMessage: status === 'failed' ? 'Seed failure fixture' : null,
      attachedAt: status === 'attached' ? dateAgo(5) : null,
      deletedAt: status === 'deleted' ? dateAgo(2) : null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 90 })),
      updatedAt: dateAgo(1),
      ...extra,
    });
  };

  const purposes = [
    'avatar',
    'house',
    'room',
    'maintenance',
    'payment_proof',
    'meter_reading',
    'kyc',
    'contract_pdf',
    'handover',
    'chat_attachment',
    'app_logo',
    'bank_qr',
  ];
  for (const purpose of purposes) {
    addMedia(`seed-core-${purpose}`, purpose, 'attached');
  }

  for (const status of ['pending', 'verifying', 'uploaded', 'attached', 'delete_pending', 'deleted', 'failed']) {
    addMedia(`seed-status-${status}`, 'house', status);
  }

  addMedia('seed-raw-authenticated', 'contract_pdf', 'attached', {
    resourceType: 'raw',
    deliveryType: 'authenticated',
  });

  const kycUploaders = uploaders.filter((user) => user.kind === 'landlord');
  for (let index = 0; index < 40; index += 1) {
    addMedia(`seed-kyc-${index}`, 'kyc', 'attached', {
      uploadedBy: (kycUploaders[index % Math.max(1, kycUploaders.length)] ?? pick(uploaders)).id,
    });
  }

  const avatarUsers = uploaders.slice(0, 20);
  for (let index = 0; index < avatarUsers.length; index += 1) {
    addMedia(`seed-avatar-${index}`, 'avatar', 'attached', {
      uploadedBy: avatarUsers[index]?.id ?? null,
    });
  }

  await insertRows(MediaAsset, rows);

  const mediaRows = await sequelize.query<{ id: number; publicId: string; purpose: string }>(
    'SELECT id, publicId, purpose FROM media_assets ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );
  const byPublicId = new Map(mediaRows.map((row) => [row.publicId, Number(row.id)]));

  for (const purpose of purposes) {
    const id = byPublicId.get(`seed-core-${purpose}`);
    if (id !== undefined) {
      const target =
        purpose === 'house'
          ? pool.house
          : purpose === 'room'
            ? pool.room
            : purpose === 'kyc'
              ? pool.kyc
              : purpose === 'contract_pdf'
                ? pool.contractPdf
                : purpose === 'maintenance'
                  ? pool.maintenance
                  : purpose === 'payment_proof'
                    ? pool.paymentProof
                    : purpose === 'meter_reading'
                      ? pool.meterReading
                      : purpose === 'handover'
                        ? pool.handover
                        : purpose === 'chat_attachment'
                          ? pool.chatAttachment
                          : purpose === 'avatar'
                            ? pool.avatar
                            : null;
      target?.push(id);
    }
  }

  for (let index = 0; index < 40; index += 1) {
    const id = byPublicId.get(`seed-kyc-${index}`);
    if (id !== undefined) {
      pool.kyc.push(id);
    }
  }

  for (let index = 0; index < avatarUsers.length; index += 1) {
    const id = byPublicId.get(`seed-avatar-${index}`);
    if (id !== undefined) {
      pool.avatar.push(id);
    }
  }

  const houseImage = byPublicId.get('seed-core-house');
  const roomImage = byPublicId.get('seed-core-room');
  if (houseImage !== undefined) {
    for (let index = 0; index < 120; index += 1) {
      addMedia(`seed-house-${index}`, 'house', 'attached');
    }
    pool.house.push(houseImage);
  }
  if (roomImage !== undefined) {
    for (let index = 0; index < 120; index += 1) {
      addMedia(`seed-room-${index}`, 'room', 'attached');
    }
    pool.room.push(roomImage);
  }

  if (rows.length > mediaRows.length) {
    const additions = rows.slice(mediaRows.length);
    await insertRows(MediaAsset, additions);
    const extraRows = await sequelize.query<{ id: number; publicId: string; purpose: string }>(
      'SELECT id, publicId, purpose FROM media_assets WHERE publicId LIKE "seed-house-%" OR publicId LIKE "seed-room-%" ORDER BY id ASC',
      { type: QueryTypes.SELECT },
    );
    for (const row of extraRows) {
      const numericId = Number(row.id);
      if (row.publicId.startsWith('seed-house-')) {
        pool.house.push(numericId);
      } else if (row.publicId.startsWith('seed-room-')) {
        pool.room.push(numericId);
      }
    }
  }

  const avatarIds = pool.avatar.slice(0, avatarUsers.length);
  for (let index = 0; index < avatarUsers.length; index += 1) {
    const avatarId = avatarIds[index];
    if (avatarId !== undefined) {
      await User.update(
        { avatarMediaId: avatarId },
        { where: { id: avatarUsers[index]?.id ?? 0 } },
      );
    }
  }

  return pool;
};

const seedIdentities = async (
  users: SeedUser[],
  media: MediaPools,
  admins: SeedUser[],
): Promise<void> => {
  const rows: Array<Record<string, unknown>> = [];

  users.forEach((user, index) => {
    if (user.kind === 'admin') {
      return;
    }
    const plainIdCard = idCardFor(index);
    const kycFront = media.kyc[index % Math.max(1, media.kyc.length)];
    const kycBack = media.kyc[(index + 1) % Math.max(1, media.kyc.length)];
    const includeKyc = user.kind === 'tenant' || user.kind === 'landlord';
    rows.push({
      userId: user.id,
      idCardNumber: idCardCipher.encrypt(plainIdCard),
      idCardHash: idCardCipher.blindIndex(plainIdCard),
      idCardIssuedDate: dateOnly(dateAgo(faker.number.int({ min: 365, max: 2_000 }))),
      idCardIssuedPlace: faker.location.city(),
      dateOfBirth: dateOnly(dateAgo(faker.number.int({ min: 18 * 365, max: 55 * 365 }))),
      gender: (['male', 'female', 'other'] as const)[index % 3] ?? 'other',
      hometown: faker.location.city(),
      permanentAddress: faker.location.streetAddress(),
      idCardFrontMediaId: includeKyc ? (kycFront ?? null) : null,
      idCardBackMediaId: includeKyc ? (kycBack ?? null) : null,
      updatedAt: dateAgo(2),
    });
  });

  await insertRows(UserIdentity, rows);

  const profileRows: Array<Record<string, unknown>> = [];
  const statuses = [
    ...Array.from({ length: 24 }, () => 'approved'),
    'pending',
    'pending',
    'rejected',
    'rejected',
    'suspended',
    'suspended',
  ] as const;

  users
    .filter((user) => user.kind === 'landlord')
    .forEach((landlord, index) => {
      const kycStatus = statuses[index % statuses.length] ?? 'pending';
      profileRows.push({
        userId: landlord.id,
        displayName: faker.company.name(),
        taxCode: chance(0.7)
          ? String(faker.number.int({ min: 8_000_000_000, max: 9_999_999_999 }))
          : null,
        kycStatus,
        rejectReason: kycStatus === 'rejected' ? 'Hồ sơ chưa đầy đủ' : null,
        reviewedBy: kycStatus === 'pending' ? null : admins[0]?.id ?? null,
        reviewedAt: kycStatus === 'pending' ? null : dateAgo(faker.number.int({ min: 1, max: 200 })),
        commissionPercent:
          kycStatus === 'approved' ? new Decimal(5 + (index % 4)).toFixed(2) : null,
        createdAt: dateAgo(faker.number.int({ min: 30, max: 500 })),
        updatedAt: dateAgo(2),
      });
    });

  await insertRows(LandlordProfile, profileRows);
};

const seedBankAccounts = async (
  users: SeedUser[],
): Promise<{ byUser: Map<number, number>; platformId: number }> => {
  const rows: Array<Record<string, unknown>> = [];
  const platformNumber = '0011002233445';
  rows.push({
    ownerType: 'platform',
    userId: null,
    bankName: 'Vietcombank',
    bankBin: '970436',
    accountNumber: bankAccountCipher.encrypt(platformNumber),
    accountNumberHash: bankAccountCipher.blindIndex(platformNumber),
    accountHolder: 'CONG TY RENTAL LIGHT',
    qrCodeMediaId: null,
    isDefault: true,
    isActive: true,
    createdAt: dateAgo(500),
    updatedAt: dateAgo(1),
  });

  const landlords = users.filter((user) => user.kind === 'landlord');
  const landlordBanks: ReadonlyArray<{ name: string; bin: string }> = [
    { name: 'Vietcombank', bin: '970436' },
    { name: 'BIDV', bin: '970418' },
    { name: 'Techcombank', bin: '970407' },
    { name: 'MB Bank', bin: '970422' },
    { name: 'ACB', bin: '970416' },
    { name: 'Sacombank', bin: '970403' },
  ];
  landlords.forEach((landlord, index) => {
    const number = String(10_000_000_000 + index);
    const bank = landlordBanks[index % landlordBanks.length]!;
    rows.push({
      ownerType: 'landlord',
      userId: landlord.id,
      bankName: bank.name,
      bankBin: bank.bin,
      accountNumber: bankAccountCipher.encrypt(number),
      accountNumberHash: bankAccountCipher.blindIndex(number),
      accountHolder: landlord.fullName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toUpperCase(),
      qrCodeMediaId: null,
      isDefault: index % 10 !== 9,
      isActive: true,
      createdAt: dateAgo(faker.number.int({ min: 20, max: 400 })),
      updatedAt: dateAgo(1),
    });
  });

  await insertRows(BankAccount, rows);

  const dbRows = await sequelize.query<{ id: number; ownerType: string; userId: number | null }>(
    'SELECT id, ownerType, userId FROM bank_accounts ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );

  const byUser = new Map<number, number>();
  let platformId = 0;
  for (const row of dbRows) {
    if (row.ownerType === 'platform') {
      platformId = Number(row.id);
    } else if (row.userId !== null) {
      byUser.set(Number(row.userId), Number(row.id));
    }
  }

  return { byUser, platformId };
};

const seedPrimaryRoles = async (
  users: SeedUser[],
  admins: SeedUser[],
): Promise<Record<string, number>> => {
  const roles = (await Role.findAll({
    attributes: ['id', 'name'],
  })) as unknown as Array<{ id: number; name: string }>;
  const roleIds = Object.fromEntries(roles.map((role) => [role.name, Number(role.id)]));
  const grantedBy = admins[0]?.id ?? null;
  const rows: Array<Record<string, unknown>> = [];

  for (const landlord of users.filter((user) => user.kind === 'landlord')) {
    rows.push({
      userId: landlord.id,
      roleId: roleIds.landlord,
      scopeType: 'self',
      grantedBy,
      grantedAt: dateAgo(faker.number.int({ min: 20, max: 450 })),
      expiresAt: null,
      revokedAt: null,
    });
  }

  for (const tenant of users.filter((user) => user.kind === 'tenant')) {
    rows.push({
      userId: tenant.id,
      roleId: roleIds.tenant,
      scopeType: 'self',
      grantedBy,
      grantedAt: dateAgo(faker.number.int({ min: 1, max: 600 })),
      expiresAt: null,
      revokedAt: null,
    });
  }

  await insertRows(UserRole, rows);
  return roleIds;
};

const seedAuthFixtures = async (users: SeedUser[], sessions: SeedUser[]): Promise<void> => {
  const sessionReasons = [
    'logout',
    'logout_all',
    'reuse_detected',
    'admin',
    'password_change',
    'expired',
  ] as const;
  const sessionRows: Array<Record<string, unknown>> = [];

  sessionRows.push({
    userId: sessions[0]?.id ?? users[0]?.id ?? 0,
    userAgent: 'seed-browser',
    ipAddress: '127.0.0.1',
    absoluteExpiresAt: dateAhead(30),
    lastUsedAt: dateAgo(1),
    revokedAt: null,
    revokeReason: null,
    createdAt: dateAgo(2),
  });

  for (const reason of sessionReasons) {
    sessionRows.push({
      userId: sessions[1]?.id ?? users[0]?.id ?? 0,
      userAgent: `seed-${reason}`,
      ipAddress: '127.0.0.1',
      absoluteExpiresAt: dateAhead(30),
      lastUsedAt: dateAgo(10),
      revokedAt: dateAgo(5),
      revokeReason: reason,
      createdAt: dateAgo(30),
    });
  }

  await insertRows(Session, sessionRows);
  const sessionIds = await sequelize.query<{ id: number }>(
    'SELECT id FROM sessions ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );
  const sessionId = Number(sessionIds[0]?.id ?? 0);

  const refreshReasons = [...sessionReasons, 'rotated'] as const;
  const refreshRows: Array<Record<string, unknown>> = [
    {
      userId: sessions[0]?.id ?? 0,
      sessionId,
      tokenHash: hex('seed-refresh-active'),
      parentTokenId: null,
      replacedByTokenId: null,
      userAgent: 'seed-browser',
      ipAddress: '127.0.0.1',
      expiresAt: dateAhead(30),
      usedAt: null,
      revokedAt: null,
      revokeReason: null,
      reuseDetectedAt: null,
      graceAttemptHash: null,
      createdAt: dateAgo(2),
    },
  ];

  for (const reason of refreshReasons) {
    refreshRows.push({
      userId: sessions[1]?.id ?? users[0]?.id ?? 0,
      sessionId,
      tokenHash: hex(`seed-refresh-${reason}`),
      parentTokenId: null,
      replacedByTokenId: null,
      userAgent: `seed-${reason}`,
      ipAddress: '127.0.0.1',
      expiresAt: dateAhead(30),
      usedAt: reason === 'rotated' ? dateAgo(5) : null,
      revokedAt: dateAgo(5),
      revokeReason: reason,
      reuseDetectedAt: reason === 'reuse_detected' ? dateAgo(4) : null,
      graceAttemptHash: null,
      createdAt: dateAgo(20),
    });
  }

  await insertRows(RefreshToken, refreshRows);

  const otpPurposes = [
    'register',
    'login',
    'reset_password',
    'change_phone',
    'change_email',
    'verify_phone',
    'verify_email',
    'bank_account_change',
  ] as const;
  await insertRows(
    OtpCode,
    otpPurposes.map((purpose, index) => ({
      userId: purpose === 'register' ? null : users[index]?.id ?? users[0]?.id ?? 0,
      target: purpose === 'register' ? emailFor('new-user', 0) : phoneFor(9_000 + index),
      channel: index % 2 === 0 ? 'sms' : 'email',
      purpose,
      codeHash: hex(`seed-otp-${purpose}`),
      attempts: index % 3,
      expiresAt: dateAhead(1),
      consumedAt: index === 0 ? dateAgo(1) : null,
      createdAt: dateAgo(1),
    })),
  );

  const eventTypes = [
    'login',
    'login_failed',
    'refresh',
    'refresh_rejected',
    'reuse_detected',
    'logout',
    'logout_all',
    'session_revoked',
  ] as const;
  await insertRows(
    SecurityEvent,
    eventTypes.map((type, index) => ({
      userId: users[index]?.id ?? null,
      sessionId: index % 2 === 0 ? sessionId : null,
      type,
      ipAddress: '127.0.0.1',
      userAgent: 'seed-agent',
      detail: { seed: true, type },
      createdAt: dateAgo(index + 1),
    })),
  );

  await insertRows(
    DeviceToken,
    (['ios', 'android', 'web'] as const).map((platform, index) => ({
      userId: sessions[index]?.id ?? users[0]?.id ?? 0,
      token: `seed-device-${platform}-${hex(platform).slice(0, 20)}`,
      platform,
      lastUsedAt: dateAgo(1),
      createdAt: dateAgo(100),
    })),
  );
};

export const seedAuth = async (): Promise<AuthSeedResult> => {
  const users = await seedUsers();
  const admins = users.filter((user) => user.kind === 'admin');
  const landlords = users.filter((user) => user.kind === 'landlord');
  const tenants = users.filter((user) => user.kind === 'tenant');
  const media = await seedMedia(users);
  await seedIdentities(users, media, admins);
  const banks = await seedBankAccounts(users);
  const roleIds = await seedPrimaryRoles(users, admins);
  await seedAuthFixtures(users, [...admins, ...landlords, ...tenants]);

  const demoAdmin = admins[0];
  const demoLandlord = landlords[0];
  const demoTenant = tenants[0];
  if (demoAdmin === undefined || demoLandlord === undefined || demoTenant === undefined) {
    throw new Error('Demo users were not created');
  }

  return {
    users,
    admins,
    landlords,
    tenants,
    demo: { admin: demoAdmin, landlord: demoLandlord, tenant: demoTenant },
    roleIds,
    media,
    bankAccountByUser: banks.byUser,
    platformBankAccountId: banks.platformId,
  };
};
