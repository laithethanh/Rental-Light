import type { Transaction } from 'sequelize';
import { LandlordProfile, type LandlordProfileAttributes } from '../models';
import { appError } from '../utils/AppError';

export type LandlordProfileInstance = LandlordProfileAttributes;

/**
 * Enforces the KYC gate for landlord-only write operations. A missing/pending/
 * rejected profile means the user has not been approved yet; a suspended
 * profile means an administrator has explicitly blocked the landlord.
 */
export const assertLandlordApproved = async (
  userId: number,
  transaction?: Transaction,
): Promise<LandlordProfileInstance> => {
  const profile = (await LandlordProfile.findByPk(userId, {
    transaction,
    ...(transaction === undefined ? {} : { lock: transaction.LOCK.UPDATE }),
  })) as LandlordProfileInstance | null;

  if (profile === null) {
    throw appError('LANDLORD_KYC_REQUIRED');
  }

  switch (profile.kycStatus) {
    case 'approved':
      return profile;
    case 'suspended':
      throw appError('LANDLORD_SUSPENDED');
    case 'pending':
    case 'rejected':
      throw appError('LANDLORD_KYC_REQUIRED');
    default:
      throw appError('LANDLORD_KYC_REQUIRED');
  }
};

export const isLandlordApproved = async (userId: number): Promise<boolean> => {
  const profile = (await LandlordProfile.findByPk(userId, {
    attributes: ['kycStatus'],
  })) as { kycStatus: string } | null;

  return profile?.kycStatus === 'approved';
};
