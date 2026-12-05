import { Op, UniqueConstraintError } from 'sequelize';
import { idCardCipher } from '../config/fieldEncryption';
import {
  House,
  LandlordProfile,
  MediaAsset,
  UserIdentity,
  type Gender,
  type UserIdentityAttributes,
} from '../models';
import { appError } from '../utils/AppError';
import {
  idCardLast3,
  isValidIdCardNumber,
  maskIdCardNumber,
  normalizeIdCardNumber,
} from '../utils/identity';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { withTransactionRetry } from '../utils/transaction';
import { assertUserActive } from '../utils/userStatus';
import type { UpsertIdentityInput } from '../validators/identity.validator';
import { recordActivity } from './activityLog.service';
import { attachMedia } from './media/mediaAttachment.service';
import { queueMediaDeletion } from './media/media.service';
import { createNotification } from './notification.service';
import { bumpPublicCatalogCache } from './publicCatalogCache.service';
import type { RequestContext } from './session.service';
import { getAuthenticatedUser } from './user.service';

export interface IdentityView {
  userId: number;
  idCardNumberMasked: string | null;
  idCardNumberLast3: string | null;
  idCardIssuedDate: string | null;
  idCardIssuedPlace: string | null;
  dateOfBirth: string | null;
  gender: Gender | null;
  hometown: string | null;
  permanentAddress: string | null;
  idCardFrontMediaId: number | null;
  idCardBackMediaId: number | null;
  isComplete: boolean;
}

type IdentityRow = UserIdentityAttributes;

const readPlainIdCardNumber = (row: IdentityRow): string | null => {
  if (row.idCardNumber === null) {
    return null;
  }

  return idCardCipher.isEncrypted(row.idCardNumber)
    ? idCardCipher.decrypt(row.idCardNumber)
    : row.idCardNumber;
};

const isIdentityComplete = (row: IdentityRow | null): boolean =>
  row !== null &&
  row.idCardNumber !== null &&
  row.idCardHash !== null &&
  row.idCardFrontMediaId !== null &&
  row.idCardBackMediaId !== null;

export const toIdentityView = (
  row: IdentityRow | null,
  fallbackUserId = 0,
): IdentityView => {
  const plain = row === null ? null : readPlainIdCardNumber(row);

  return {
    userId: row?.userId ?? fallbackUserId,
    idCardNumberMasked: plain === null ? null : maskIdCardNumber(plain),
    idCardNumberLast3: plain === null ? null : idCardLast3(plain),
    idCardIssuedDate: row?.idCardIssuedDate ?? null,
    idCardIssuedPlace: row?.idCardIssuedPlace ?? null,
    dateOfBirth: row?.dateOfBirth ?? null,
    gender: row?.gender ?? null,
    hometown: row?.hometown ?? null,
    permanentAddress: row?.permanentAddress ?? null,
    idCardFrontMediaId: row?.idCardFrontMediaId ?? null,
    idCardBackMediaId: row?.idCardBackMediaId ?? null,
    isComplete: isIdentityComplete(row),
  };
};

export const getMyIdentity = async (userId: number): Promise<IdentityView> => {
  const row = (await UserIdentity.findByPk(userId)) as unknown as IdentityRow | null;
  return toIdentityView(row, userId);
};

export const getIdentityRow = async (
  userId: number,
  options: { transaction?: import('sequelize').Transaction; lock?: boolean } = {},
): Promise<IdentityRow | null> => {
  const row = (await UserIdentity.findByPk(userId, {
    transaction: options.transaction,
    ...(options.lock === true && options.transaction !== undefined
      ? { lock: options.transaction.LOCK.UPDATE }
      : {}),
  })) as unknown as IdentityRow | null;

  return row;
};

const releaseMedia = async (
  mediaId: number | null,
  transaction: import('sequelize').Transaction,
): Promise<number | null> => {
  if (mediaId === null) {
    return null;
  }

  const [affected] = await MediaAsset.update(
    { status: 'delete_pending' },
    { where: { id: mediaId, status: 'attached' }, transaction },
  );

  return affected === 1 ? mediaId : null;
};

export const upsertMyIdentity = async (
  userId: number,
  input: UpsertIdentityInput,
  context: RequestContext,
): Promise<IdentityView> => {
  const normalizedNumber = normalizeIdCardNumber(input.idCardNumber);

  if (!isValidIdCardNumber(normalizedNumber)) {
    throw appError('VALIDATION_ERROR', {
      details: [
        {
          path: 'idCardNumber',
          message: 'Số CCCD phải gồm 9 hoặc 12 chữ số.',
        },
      ],
    });
  }

  if (input.idCardFrontMediaId === input.idCardBackMediaId) {
    throw appError('VALIDATION_ERROR', {
      details: [
        {
          path: 'idCardBackMediaId',
          message: 'Ảnh mặt trước và mặt sau phải là hai tệp khác nhau.',
        },
      ],
    });
  }

  const encryptedNumber = idCardCipher.encrypt(normalizedNumber);
  const idCardHash = idCardCipher.blindIndex(normalizedNumber);
  const mediaToDelete: number[] = [];

  await withTransactionRetry(async (transaction) => {
    const user = await getAuthenticatedUser(userId, {
      transaction,
      lockForUpdate: true,
    });
    assertUserActive(user);

    const existing = (await UserIdentity.findByPk(userId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as IdentityRow | null;

    const duplicate = (await UserIdentity.findOne({
      where: { idCardHash, userId: { [Op.ne]: userId } },
      attributes: ['userId'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as { userId: number } | null;

    if (duplicate !== null) {
      throw appError('ID_CARD_ALREADY_USED');
    }

    const oldFrontMediaId = existing?.idCardFrontMediaId ?? null;
    const oldBackMediaId = existing?.idCardBackMediaId ?? null;

    const values = {
      idCardNumber: encryptedNumber,
      idCardHash,
      idCardIssuedDate: input.idCardIssuedDate ?? null,
      idCardIssuedPlace: input.idCardIssuedPlace ?? null,
      dateOfBirth: input.dateOfBirth ?? null,
      gender: input.gender ?? null,
      hometown: input.hometown ?? null,
      permanentAddress: input.permanentAddress ?? null,
      idCardFrontMediaId: input.idCardFrontMediaId,
      idCardBackMediaId: input.idCardBackMediaId,
      updatedAt: new Date(),
    };

    if (existing === null) {
      await UserIdentity.create({ userId, ...values }, { transaction });
    } else {
      await UserIdentity.update(values, { where: { userId }, transaction });
    }

    if (input.idCardFrontMediaId !== oldFrontMediaId) {
      await attachMedia({
        mediaId: input.idCardFrontMediaId,
        actorId: userId,
        purpose: 'kyc',
        transaction,
        attach: async () => undefined,
      });
    }

    if (input.idCardBackMediaId !== oldBackMediaId) {
      await attachMedia({
        mediaId: input.idCardBackMediaId,
        actorId: userId,
        purpose: 'kyc',
        transaction,
        attach: async () => undefined,
      });
    }

    for (const staleMediaId of [oldFrontMediaId, oldBackMediaId]) {
      if (
        staleMediaId !== null &&
        staleMediaId !== input.idCardFrontMediaId &&
        staleMediaId !== input.idCardBackMediaId
      ) {
        const released = await releaseMedia(staleMediaId, transaction);

        if (released !== null) {
          mediaToDelete.push(released);
        }
      }
    }

    const identityChanged =
      existing === null ||
      existing.idCardHash !== idCardHash ||
      oldFrontMediaId !== input.idCardFrontMediaId ||
      oldBackMediaId !== input.idCardBackMediaId ||
      (existing.idCardIssuedDate ?? null) !== (input.idCardIssuedDate ?? null) ||
      (existing.idCardIssuedPlace ?? null) !== (input.idCardIssuedPlace ?? null) ||
      (existing.dateOfBirth ?? null) !== (input.dateOfBirth ?? null) ||
      (existing.gender ?? null) !== (input.gender ?? null) ||
      (existing.hometown ?? null) !== (input.hometown ?? null) ||
      (existing.permanentAddress ?? null) !== (input.permanentAddress ?? null);

    if (identityChanged) {
      const profile = (await LandlordProfile.findByPk(userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as unknown as { kycStatus: string } | null;

      if (profile !== null && profile.kycStatus === 'approved') {
        await LandlordProfile.update(
          {
            kycStatus: 'pending',
            reviewedBy: null,
            reviewedAt: null,
            rejectReason: null,
          },
          { where: { userId }, transaction },
        );

        await House.update(
          { listingStatus: 'hidden', hiddenByAdmin: false, hiddenReason: null },
          {
            where: { landlordId: userId, listingStatus: 'published' },
            transaction,
          },
        );

        await createNotification(
          {
            userId,
            title: 'Hồ sơ chủ trọ cần duyệt lại',
            message:
              'Thông tin định danh của bạn vừa thay đổi nên hồ sơ chủ trọ được đưa về trạng thái chờ duyệt.',
            relatedType: 'landlord_profile',
            relatedId: userId,
          },
          transaction,
        );

        await recordActivity(
          {
            userId,
            actionType: 'landlord.kyc.reset',
            entityType: 'landlord_profile',
            entityId: userId,
            description:
              'Hồ sơ chủ trọ được đưa về chờ duyệt do thông tin định danh thay đổi.',
            oldData: { kycStatus: profile.kycStatus },
            newData: { kycStatus: 'pending' },
            context,
          },
          { transaction },
        );
      }
    }

    await recordActivity(
      {
        userId,
        actionType: 'identity.update',
        entityType: 'user_identity',
        entityId: userId,
        description: 'Cập nhật thông tin định danh.',
        oldData:
          existing === null
            ? null
            : {
                idCardNumberLast3:
                  readPlainIdCardNumber(existing) === null
                    ? null
                    : idCardLast3(readPlainIdCardNumber(existing) as string),
                idCardFrontMediaId: existing.idCardFrontMediaId,
                idCardBackMediaId: existing.idCardBackMediaId,
                dateOfBirth: existing.dateOfBirth,
              },
        newData: {
          idCardNumberLast3: idCardLast3(normalizedNumber),
          idCardFrontMediaId: input.idCardFrontMediaId,
          idCardBackMediaId: input.idCardBackMediaId,
          dateOfBirth: input.dateOfBirth ?? null,
        },
        context,
      },
      { transaction },
    );
  }).catch((error: unknown) => {
    if (error instanceof UniqueConstraintError) {
      throw mapUniqueConstraintError(error);
    }

    throw error;
  });

  void bumpPublicCatalogCache();

  for (const mediaId of mediaToDelete) {
    await queueMediaDeletion(mediaId);
  }

  return getMyIdentity(userId);
};
