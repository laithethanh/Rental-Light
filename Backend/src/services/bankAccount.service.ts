import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import { bankAccountCipher } from '../config/fieldEncryption';
import { env } from '../config/env';
import {
  BankAccount,
  House,
  MediaAsset,
  Payment,
  sequelize,
  type BankAccountAttributes,
} from '../models';
import { appError } from '../utils/AppError';
import {
  isValidAccountHolder,
  isValidBankAccountNumber,
  isValidBankName,
  maskBankAccountNumber,
  normalizeAccountHolder,
  normalizeBankAccountNumber,
  normalizeBankName,
} from '../utils/bankAccount';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { withTransactionRetry } from '../utils/transaction';
import { assertUserActive } from '../utils/userStatus';
import type {
  CreateBankAccountInput,
  UpdateBankAccountInput,
} from '../validators/bankAccount.validator';
import { recordActivity } from './activityLog.service';
import { assertLandlordApproved } from './landlordAccess.service';
import { buildMediaUrl } from './media/cloudinary.client';
import { attachMedia } from './media/mediaAttachment.service';
import { queueMediaDeletion } from './media/media.service';
import { createNotification } from './notification.service';
import {
  OTP_PURPOSE_BANK_ACCOUNT_CHANGE,
  assertOtpUsable,
  consumeOtpAfterCommit,
  findLatestOtp,
  releaseOtpReservation,
  reserveValidOtp,
} from './otp.service';
import type { OtpCodeInstance } from './otp.service';
import type { RequestContext } from './session.service';
import { getAuthenticatedUser } from './user.service';

export interface BankAccountView {
  id: number;
  bankName: string;
  bankBin: string | null;
  accountNumberMasked: string;
  accountHolder: string;
  qrCodeMediaId: number | null;
  qrCodeUrl: string | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

type BankAccountRow = BankAccountAttributes;

const readPlainAccountNumber = (row: BankAccountRow): string =>
  bankAccountCipher.isEncrypted(row.accountNumber)
    ? bankAccountCipher.decrypt(row.accountNumber)
    : row.accountNumber;

const resolveQrUrl = async (mediaId: number | null): Promise<string | null> => {
  if (mediaId === null || !env.cloudinary.configured) {
    return null;
  }

  const media = (await MediaAsset.findByPk(mediaId)) as unknown as {
    publicId: string;
    resourceType: 'image' | 'raw';
    deliveryType: 'upload' | 'authenticated';
    format: string;
    status: string;
  } | null;

  if (media === null || (media.status !== 'uploaded' && media.status !== 'attached')) {
    return null;
  }

  return buildMediaUrl(media);
};

const toView = async (row: BankAccountRow): Promise<BankAccountView> => ({
  id: row.id,
  bankName: row.bankName,
  bankBin: row.bankBin,
  accountNumberMasked: maskBankAccountNumber(readPlainAccountNumber(row)),
  accountHolder: row.accountHolder,
  qrCodeMediaId: row.qrCodeMediaId,
  qrCodeUrl: await resolveQrUrl(row.qrCodeMediaId),
  isDefault: row.isDefault,
  isActive: row.isActive,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

const assertOwnedAccountExists = async (userId: number, accountId: number): Promise<void> => {
  const row = (await BankAccount.findOne({
    where: { id: accountId, ownerType: 'landlord', userId },
    attributes: ['id'],
  })) as { id: number } | null;

  if (row === null) {
    throw appError('BANK_ACCOUNT_NOT_FOUND');
  }
};

const findOwnedAccount = async (
  userId: number,
  accountId: number,
  transaction: Transaction,
  lock = true,
): Promise<BankAccountRow> => {
  const row = (await BankAccount.findOne({
    where: { id: accountId, ownerType: 'landlord', userId },
    transaction,
    ...(lock ? { lock: transaction.LOCK.UPDATE } : {}),
  })) as unknown as BankAccountRow | null;

  if (row === null) {
    throw appError('BANK_ACCOUNT_NOT_FOUND');
  }

  return row;
};

const isAccountReferenced = async (
  accountId: number,
  transaction: Transaction,
): Promise<boolean> => {
  const [payments, houses] = await Promise.all([
    Payment.count({ where: { receiverBankAccountId: accountId }, transaction }),
    House.count({ where: { defaultBankAccountId: accountId }, transaction }),
  ]);

  return payments + houses > 0;
};

interface BankChangeOtpReservation {
  otp: OtpCodeInstance;
  reservationToken: string;
}

const reserveBankChangeOtp = async (
  userId: number,
  otpCode: string,
): Promise<BankChangeOtpReservation> => {
  const user = await getAuthenticatedUser(userId);
  assertUserActive(user);

  if (user.phone === null || user.phone === '' || user.phoneVerifiedAt === null) {
    throw appError('PHONE_NOT_VERIFIED');
  }

  const phone = user.phone;
  const transaction = await sequelize.transaction();
  let committed = false;
  let reservation: BankChangeOtpReservation | null = null;

  try {
    const otp = await findLatestOtp({
      userId,
      target: phone,
      channel: 'sms',
      purpose: OTP_PURPOSE_BANK_ACCOUNT_CHANGE,
      transaction,
      lockForUpdate: true,
    });

    if (otp === null) {
      throw appError('OTP_INVALID');
    }

    assertOtpUsable(otp);
    const reservationToken = await reserveValidOtp(otpCode, otp);
    reservation = { otp, reservationToken };
    await transaction.commit();
    committed = true;

    return reservation;
  } catch (error) {
    if (!committed) {
      await transaction.rollback().catch(() => undefined);
    }

    if (reservation !== null) {
      await releaseOtpReservation(reservation.otp, reservation.reservationToken).catch(
        () => undefined,
      );
    }

    throw error;
  }
};

const runBankChangeWithOtp = async <T>(
  userId: number,
  otpCode: string,
  run: () => Promise<T>,
): Promise<T> => {
  const reservation = await reserveBankChangeOtp(userId, otpCode);
  let result: T;

  try {
    result = await run();
  } catch (error) {
    await releaseOtpReservation(reservation.otp, reservation.reservationToken).catch(
      () => undefined,
    );
    throw error;
  }

  await consumeOtpAfterCommit(reservation.otp, reservation.reservationToken);

  return result;
};

const validateBankFields = (input: {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}): { bankName: string; accountNumber: string; accountHolder: string } => {
  const bankName = normalizeBankName(input.bankName);
  const accountNumber = normalizeBankAccountNumber(input.accountNumber);
  const accountHolder = normalizeAccountHolder(input.accountHolder);

  if (!isValidBankName(bankName)) {
    throw appError('VALIDATION_ERROR', {
      details: [{ path: 'bankName', message: 'Tên ngân hàng không hợp lệ.' }],
    });
  }

  if (!isValidBankAccountNumber(accountNumber)) {
    throw appError('VALIDATION_ERROR', {
      details: [
        { path: 'accountNumber', message: 'Số tài khoản phải gồm 6 đến 19 chữ số.' },
      ],
    });
  }

  if (!isValidAccountHolder(accountHolder)) {
    throw appError('VALIDATION_ERROR', {
      details: [
        {
          path: 'accountHolder',
          message: 'Tên chủ tài khoản không hợp lệ (chỉ gồm chữ, số, khoảng trắng).',
        },
      ],
    });
  }

  return { bankName, accountNumber, accountHolder };
};

const buildAccountIdentity = (values: {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}) => ({
  bankName: values.bankName,
  accountNumber: bankAccountCipher.encrypt(values.accountNumber),
  accountNumberHash: bankAccountCipher.blindIndex(values.accountNumber),
  accountHolder: values.accountHolder,
});

export const listMyBankAccounts = async (userId: number): Promise<BankAccountView[]> => {
  const rows = (await BankAccount.findAll({
    where: { ownerType: 'landlord', userId },
    order: [
      ['isActive', 'DESC'],
      ['isDefault', 'DESC'],
      ['createdAt', 'ASC'],
      ['id', 'ASC'],
    ],
  })) as unknown as BankAccountRow[];

  return Promise.all(rows.map(toView));
};

export const createMyBankAccount = async (
  userId: number,
  input: CreateBankAccountInput,
  context: RequestContext,
): Promise<BankAccountView> => {
  const values = validateBankFields(input);
  const identity = buildAccountIdentity(values);

  await assertLandlordApproved(userId);

  let created: BankAccountRow;

  try {
    created = await runBankChangeWithOtp(userId, input.otpCode, () =>
      withTransactionRetry(async (transaction) => {
      const user = await getAuthenticatedUser(userId, {
        transaction,
        lockForUpdate: true,
      });
      assertUserActive(user);

      await assertLandlordApproved(userId, transaction);

      const duplicate = (await BankAccount.findOne({
        where: {
          ownerType: 'landlord',
          userId,
          bankName: identity.bankName,
          accountNumberHash: identity.accountNumberHash,
        },
        attributes: ['id'],
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as { id: number } | null;

      if (duplicate !== null) {
        throw appError('BANK_ACCOUNT_DUPLICATE');
      }

      const activeCount = await BankAccount.count({
        where: { ownerType: 'landlord', userId, isActive: true },
        transaction,
      });
      const shouldDefault = input.isDefault === true || activeCount === 0;

      if (shouldDefault) {
        await BankAccount.update(
          { isDefault: false },
          {
            where: { ownerType: 'landlord', userId, isDefault: true },
            transaction,
          },
        );
      }

      const account = (await BankAccount.create(
        {
          ownerType: 'landlord',
          userId,
          bankName: identity.bankName,
          bankBin: input.bankBin ?? null,
          accountNumber: identity.accountNumber,
          accountNumberHash: identity.accountNumberHash,
          accountHolder: identity.accountHolder,
          qrCodeMediaId: input.qrCodeMediaId ?? null,
          isDefault: shouldDefault,
          isActive: true,
        },
        { transaction },
      )) as unknown as BankAccountRow;

      if (input.qrCodeMediaId !== undefined && input.qrCodeMediaId !== null) {
        await attachMedia({
          mediaId: input.qrCodeMediaId,
          actorId: userId,
          purpose: 'bank_qr',
          transaction,
          attach: async () => undefined,
        });
      }

      await createNotification(
        {
          userId,
          title: 'Đã thêm tài khoản ngân hàng',
          message: `Tài khoản ${maskBankAccountNumber(values.accountNumber)} tại ${identity.bankName} đã được thêm.`,
          relatedType: 'bank_account',
          relatedId: account.id,
        },
        transaction,
      );

      await recordActivity(
        {
          userId,
          actionType: 'bank_account.create',
          entityType: 'bank_account',
          entityId: account.id,
          description: 'Thêm tài khoản ngân hàng nhận tiền.',
          newData: {
            bankName: identity.bankName,
            accountNumber: maskBankAccountNumber(values.accountNumber),
            accountHolder: identity.accountHolder,
            isDefault: shouldDefault,
          },
          context,
        },
        { transaction },
      );

      return account;
    }),
    );
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      throw mapUniqueConstraintError(error);
    }

    throw error;
  }

  return toView(created);
};

export const updateMyBankAccount = async (
  userId: number,
  accountId: number,
  input: UpdateBankAccountInput,
  context: RequestContext,
): Promise<BankAccountView> => {
  await assertLandlordApproved(userId);
  await assertOwnedAccountExists(userId, accountId);

  const mediaToDelete: number[] = [];

  const updated = await runBankChangeWithOtp(userId, input.otpCode, () =>
    withTransactionRetry(async (transaction) => {
    const user = await getAuthenticatedUser(userId, {
      transaction,
      lockForUpdate: true,
    });
    assertUserActive(user);

    await assertLandlordApproved(userId, transaction);

    const account = await findOwnedAccount(userId, accountId, transaction);
    const currentNumber = normalizeBankAccountNumber(readPlainAccountNumber(account));

    const nextBankName =
      input.bankName === undefined ? account.bankName : normalizeBankName(input.bankName);
    const nextAccountNumber =
      input.accountNumber === undefined
        ? currentNumber
        : normalizeBankAccountNumber(input.accountNumber);
    const nextAccountHolder =
      input.accountHolder === undefined
        ? account.accountHolder
        : normalizeAccountHolder(input.accountHolder);

    const validated = validateBankFields({
      bankName: nextBankName,
      accountNumber: nextAccountNumber,
      accountHolder: nextAccountHolder,
    });

    const identityChanged =
      validated.bankName !== account.bankName ||
      validated.accountNumber !== currentNumber ||
      validated.accountHolder !== account.accountHolder ||
      (input.bankBin !== undefined && (input.bankBin ?? null) !== account.bankBin);

    if (identityChanged && (await isAccountReferenced(accountId, transaction))) {
      throw appError('BANK_ACCOUNT_IN_USE', {
        message:
          'Tài khoản đã được dùng trong giao dịch nên không thể sửa thông tin định danh. Vui lòng thêm tài khoản mới.',
      });
    }

    const nextHash =
      validated.accountNumber === currentNumber
        ? account.accountNumberHash
        : bankAccountCipher.blindIndex(validated.accountNumber);

    if (validated.accountNumber !== currentNumber) {
      const duplicate = (await BankAccount.findOne({
        where: {
          ownerType: 'landlord',
          userId,
          bankName: validated.bankName,
          accountNumberHash: nextHash,
          id: { [Op.ne]: accountId },
        },
        attributes: ['id'],
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as { id: number } | null;

      if (duplicate !== null) {
        throw appError('BANK_ACCOUNT_DUPLICATE');
      }
    }

    const changes: Partial<BankAccountAttributes> = {};
    const dataChanges: Record<string, unknown> = {};

    if (validated.bankName !== account.bankName) {
      changes.bankName = validated.bankName;
      dataChanges.bankName = validated.bankName;
    }

    if (validated.accountNumber !== currentNumber) {
      changes.accountNumber = bankAccountCipher.encrypt(validated.accountNumber);
      changes.accountNumberHash = nextHash as string;
      dataChanges.accountNumber = maskBankAccountNumber(validated.accountNumber);
    }

    if (validated.accountHolder !== account.accountHolder) {
      changes.accountHolder = validated.accountHolder;
      dataChanges.accountHolder = validated.accountHolder;
    }

    if (input.bankBin !== undefined) {
      changes.bankBin = input.bankBin ?? null;
      dataChanges.bankBin = changes.bankBin;
    }

    if (input.qrCodeMediaId !== undefined) {
      const nextQrId = input.qrCodeMediaId;

      if (nextQrId === null) {
        if (account.qrCodeMediaId !== null) {
          changes.qrCodeMediaId = null;
          const [affected] = await MediaAsset.update(
            { status: 'delete_pending' },
            { where: { id: account.qrCodeMediaId, status: 'attached' }, transaction },
          );

          if (affected === 1) {
            mediaToDelete.push(account.qrCodeMediaId);
          }
        }
        dataChanges.qrCodeMediaId = null;
      } else if (nextQrId !== account.qrCodeMediaId) {
        const oldQrId = account.qrCodeMediaId;

        await attachMedia({
          mediaId: nextQrId,
          actorId: userId,
          purpose: 'bank_qr',
          transaction,
          attach: async () => {
            await BankAccount.update(
              { qrCodeMediaId: nextQrId },
              { where: { id: accountId }, transaction },
            );
          },
        });

        changes.qrCodeMediaId = nextQrId;
        dataChanges.qrCodeMediaId = nextQrId;

        if (oldQrId !== null) {
          const [affected] = await MediaAsset.update(
            { status: 'delete_pending' },
            { where: { id: oldQrId, status: 'attached' }, transaction },
          );

          if (affected === 1) {
            mediaToDelete.push(oldQrId);
          }
        }
      }
    }

    if (Object.keys(changes).length > 0) {
      await BankAccount.update(changes, { where: { id: accountId }, transaction });
    }

    await createNotification(
      {
        userId,
        title: 'Đã cập nhật tài khoản ngân hàng',
        message: `Tài khoản ${maskBankAccountNumber(validated.accountNumber)} tại ${validated.bankName} đã được cập nhật.`,
        relatedType: 'bank_account',
        relatedId: accountId,
      },
      transaction,
    );

    await recordActivity(
      {
        userId,
        actionType: 'bank_account.update',
        entityType: 'bank_account',
        entityId: accountId,
        description: 'Cập nhật tài khoản ngân hàng nhận tiền.',
        oldData: {
          bankName: account.bankName,
          accountNumber: maskBankAccountNumber(currentNumber),
          accountHolder: account.accountHolder,
        },
        newData: dataChanges,
        context,
      },
      { transaction },
    );

    const refreshed = (await BankAccount.findByPk(accountId, {
      transaction,
    })) as unknown as BankAccountRow;

    return refreshed;
  }).catch((error: unknown) => {
    if (error instanceof UniqueConstraintError) {
      throw mapUniqueConstraintError(error);
    }

    throw error;
  }),
  );

  for (const mediaId of mediaToDelete) {
    await queueMediaDeletion(mediaId);
  }

  return toView(updated);
};

export const setDefaultBankAccount = async (
  userId: number,
  accountId: number,
  otpCode: string,
  context: RequestContext,
): Promise<BankAccountView> => {
  await assertLandlordApproved(userId);
  await assertOwnedAccountExists(userId, accountId);

  const updated = await runBankChangeWithOtp(userId, otpCode, () =>
    withTransactionRetry(async (transaction) => {
    const user = await getAuthenticatedUser(userId, {
      transaction,
      lockForUpdate: true,
    });
    assertUserActive(user);

    await assertLandlordApproved(userId, transaction);

    const account = await findOwnedAccount(userId, accountId, transaction);

    if (!account.isActive) {
      throw appError('BANK_ACCOUNT_NOT_FOUND');
    }

    if (!account.isDefault) {
      await BankAccount.update(
        { isDefault: false },
        {
          where: { ownerType: 'landlord', userId, isDefault: true },
          transaction,
        },
      );

      await BankAccount.update(
        { isDefault: true },
        { where: { id: accountId, isActive: true }, transaction },
      );

      await createNotification(
        {
          userId,
          title: 'Đã đổi tài khoản mặc định',
          message: `Tài khoản ${maskBankAccountNumber(readPlainAccountNumber(account))} tại ${account.bankName} đã trở thành tài khoản mặc định.`,
          relatedType: 'bank_account',
          relatedId: accountId,
        },
        transaction,
      );

      await recordActivity(
        {
          userId,
          actionType: 'bank_account.set_default',
          entityType: 'bank_account',
          entityId: accountId,
          description: 'Đặt tài khoản ngân hàng mặc định.',
          oldData: { isDefault: false },
          newData: { isDefault: true },
          context,
        },
        { transaction },
      );
    }

    const refreshed = (await BankAccount.findByPk(accountId, {
      transaction,
    })) as unknown as BankAccountRow;

    return refreshed;
  }).catch((error: unknown) => {
    if (error instanceof UniqueConstraintError) {
      throw mapUniqueConstraintError(error);
    }

    throw error;
  }),
  );

  return toView(updated);
};

export const deactivateMyBankAccount = async (
  userId: number,
  accountId: number,
  otpCode: string,
  context: RequestContext,
): Promise<BankAccountView> => {
  await assertLandlordApproved(userId);
  await assertOwnedAccountExists(userId, accountId);

  const updated = await runBankChangeWithOtp(userId, otpCode, () =>
    withTransactionRetry(async (transaction) => {
    const user = await getAuthenticatedUser(userId, {
      transaction,
      lockForUpdate: true,
    });
    assertUserActive(user);

    await assertLandlordApproved(userId, transaction);

    const account = await findOwnedAccount(userId, accountId, transaction);

    if (!account.isActive) {
      return account;
    }

    const houseCount = await House.count({
      where: { defaultBankAccountId: accountId },
      transaction,
    });

    if (houseCount > 0) {
      throw appError('BANK_ACCOUNT_IN_USE', {
        message: 'Tài khoản đang là mặc định của nhà nên không thể ngừng sử dụng.',
      });
    }

    await BankAccount.update(
      { isDefault: false, isActive: false },
      { where: { id: accountId }, transaction },
    );

    if (account.isDefault) {
      const replacement = (await BankAccount.findOne({
        where: {
          ownerType: 'landlord',
          userId,
          isActive: true,
          id: { [Op.ne]: accountId },
        },
        order: [
          ['createdAt', 'ASC'],
          ['id', 'ASC'],
        ],
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as unknown as BankAccountRow | null;

      if (replacement !== null) {
        await BankAccount.update(
          { isDefault: true },
          { where: { id: replacement.id, isActive: true }, transaction },
        );
      }
    }

    await createNotification(
      {
        userId,
        title: 'Đã ngừng sử dụng tài khoản ngân hàng',
        message: `Tài khoản ${maskBankAccountNumber(readPlainAccountNumber(account))} tại ${account.bankName} đã được ngừng sử dụng.`,
        relatedType: 'bank_account',
        relatedId: accountId,
      },
      transaction,
    );

    await recordActivity(
      {
        userId,
        actionType: 'bank_account.deactivate',
        entityType: 'bank_account',
        entityId: accountId,
        description: 'Ngừng sử dụng tài khoản ngân hàng nhận tiền.',
        oldData: { isActive: true, isDefault: account.isDefault },
        newData: { isActive: false, isDefault: false },
        context,
      },
      { transaction },
    );

    const refreshed = (await BankAccount.findByPk(accountId, {
      transaction,
    })) as unknown as BankAccountRow;

    return refreshed;
  }),
  );

  return toView(updated);
};
