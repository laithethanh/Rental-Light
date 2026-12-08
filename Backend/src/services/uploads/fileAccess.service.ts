import type { Request } from 'express';
import { Op } from 'sequelize';
import { PERMISSION_CODES, type PermissionCode } from '../../constants/rbac';
import {
  Contract,
  ContractOccupant,
  ElectricWaterUsage,
  HandoverItem,
  HandoverRecord,
  MaintenanceImage,
  MediaAsset,
  Message,
  Payment,
  UserIdentity,
  type MediaAssetAttributes,
  type MediaPurpose,
} from '../../models';
import { appError } from '../../utils/AppError';
import { buildMediaUrlWithExpiry } from '../media/cloudinary.client';
import { matchingPermissionGrants, isPermissionGranted } from '../../middleware/permissionPolicy';
import { getResourceScope } from '../resourceScope.service';
import { buildObjectKeyFromPublicId } from './objectKey';
import { getUploadPolicy } from './upload.policy';

export interface FileAccessInput {
  mediaId?: number;
  key?: string;
}

export interface FileAccessResult {
  mediaId: number;
  objectKey: string;
  url: string;
  expiresAt: string | null;
}

const PRIVATE_PERMISSION_BY_PURPOSE: Partial<Record<MediaPurpose, PermissionCode>> = {
  kyc: PERMISSION_CODES.ACCOUNTS_KYC_APPROVE,
  payment_proof: PERMISSION_CODES.PAYMENT_VIEW,
  contract_pdf: PERMISSION_CODES.CONTRACT_VIEW,
  handover: PERMISSION_CODES.CONTRACT_VIEW,
  maintenance: PERMISSION_CODES.MAINTENANCE_VIEW,
  meter_reading: PERMISSION_CODES.BILL_VIEW,
  chat_attachment: PERMISSION_CODES.CHAT_USE,
};

const keyToPublicId = (key: string): string =>
  key.replace(/\.(pdf|jpe?g|png|webp)$/i, '');

const findMedia = async (input: FileAccessInput): Promise<MediaAssetAttributes | null> => {
  if (input.mediaId !== undefined) {
    return (await MediaAsset.findByPk(input.mediaId)) as unknown as MediaAssetAttributes | null;
  }

  if (input.key === undefined) {
    return null;
  }

  const candidates = [...new Set([keyToPublicId(input.key), input.key])];

  for (const publicId of candidates) {
    const media = (await MediaAsset.findOne({
      where: { publicId },
    })) as unknown as MediaAssetAttributes | null;

    if (media !== null) {
      return media;
    }
  }

  return null;
};

const scopeForPurpose = async (
  req: Request,
  media: MediaAssetAttributes,
): Promise<{ houseId: number | null; ownerUserIds: number[]; subjectUserIds: number[] } | null> => {
  switch (media.purpose) {
    case 'payment_proof': {
      const payment = (await Payment.findOne({
        where: { proofImageMediaId: media.id },
        attributes: ['id'],
      })) as { id: number } | null;

      return payment === null ? null : getResourceScope(req, 'payment', payment.id);
    }

    case 'contract_pdf': {
      const contract = (await Contract.findOne({
        where: { contractPdfMediaId: media.id },
        attributes: ['id'],
      })) as { id: number } | null;

      return contract === null ? null : getResourceScope(req, 'contract', contract.id);
    }

    case 'handover': {
      const item = (await HandoverItem.findOne({
        where: { photoMediaId: media.id },
        attributes: ['handoverId'],
      })) as { handoverId: number } | null;

      if (item === null) {
        return null;
      }

      const handover = (await HandoverRecord.findByPk(item.handoverId, {
        attributes: ['id', 'contractId'],
      })) as { id: number; contractId: number } | null;

      return handover === null
        ? null
        : getResourceScope(req, 'contract', handover.contractId);
    }

    case 'meter_reading': {
      const usage = (await ElectricWaterUsage.findOne({
        where: { imageProofMediaId: media.id },
        attributes: ['id'],
      })) as { id: number } | null;

      return usage === null
        ? null
        : getResourceScope(req, 'electric_water_usage', usage.id);
    }

    case 'maintenance': {
      const image = (await MaintenanceImage.findOne({
        where: { mediaId: media.id },
        attributes: ['requestId'],
      })) as { requestId: number } | null;

      return image === null
        ? null
        : getResourceScope(req, 'maintenance_request', image.requestId);
    }

    case 'chat_attachment': {
      const message = (await Message.findOne({
        where: { attachmentMediaId: media.id },
        attributes: ['conversationId'],
      })) as { conversationId: number } | null;

      return message === null
        ? null
        : getResourceScope(req, 'conversation', message.conversationId);
    }

    case 'kyc': {
      const identity = (await UserIdentity.findOne({
        where: {
          [Op.or]: [
            { idCardFrontMediaId: media.id },
            { idCardBackMediaId: media.id },
          ],
        },
        attributes: ['userId'],
      })) as { userId: number } | null;

      if (identity !== null) {
        return {
          houseId: null,
          ownerUserIds: [],
          subjectUserIds: [identity.userId],
        };
      }

      const occupant = (await ContractOccupant.findOne({
        where: {
          [Op.or]: [
            { idCardFrontMediaId: media.id },
            { idCardBackMediaId: media.id },
          ],
        },
        attributes: ['contractId', 'userId'],
      })) as { contractId: number; userId: number | null } | null;

      if (occupant === null) {
        return null;
      }

      const contractScope = await getResourceScope(req, 'contract', occupant.contractId);

      if (contractScope === null || occupant.userId === null) {
        return contractScope;
      }

      return {
        ...contractScope,
        subjectUserIds: [...contractScope.subjectUserIds, occupant.userId],
      };
    }

    default:
      return null;
  }
};

export const getFileAccessUrl = async (
  req: Request,
  input: FileAccessInput,
): Promise<FileAccessResult> => {
  const rbac = req.rbac;

  if (rbac === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  const media = await findMedia(input);

  if (
    media === null ||
    (media.status !== 'uploaded' && media.status !== 'attached')
  ) {
    throw appError('FILE_NOT_FOUND');
  }

  const policy = getUploadPolicy(media.purpose);

  if (policy.deliveryType !== media.deliveryType) {
    throw appError('FILE_NOT_FOUND');
  }

  if (policy.deliveryType === 'upload') {
    const { url, expiresAt } = buildMediaUrlWithExpiry(media);

    return {
      mediaId: media.id,
      objectKey: buildObjectKeyFromPublicId(media.publicId, media.format),
      url,
      expiresAt,
    };
  }

  const permissionCode = PRIVATE_PERMISSION_BY_PURPOSE[media.purpose];

  if (permissionCode === undefined) {
    throw appError('FORBIDDEN');
  }

  if (media.status !== 'uploaded' || media.uploadedBy !== rbac.userId) {
    const scope = await scopeForPurpose(req, media);
    const isKycSubject =
      media.purpose === 'kyc' && scope?.subjectUserIds.includes(rbac.userId) === true;
    const grants = matchingPermissionGrants(rbac.permissions, permissionCode);

    if (!isKycSubject && !isPermissionGranted(grants, rbac.userId, scope ?? undefined)) {
      throw appError('FORBIDDEN');
    }
  }

  const { url, expiresAt } = buildMediaUrlWithExpiry(media);

  return {
    mediaId: media.id,
    objectKey: buildObjectKeyFromPublicId(media.publicId, media.format),
    url,
    expiresAt,
  };
};
