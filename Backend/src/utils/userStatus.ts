import type { UserStatus } from '../models/auth.models';
import { appError } from './AppError';

export interface AccountStatusHolder {
  status: UserStatus;
}

export const isUserActive = (user: AccountStatusHolder): boolean => user.status !== 'locked';

/**
 * Chặn các thao tác ghi dữ liệu từ tài khoản đã bị khóa.
 * Không đặt kiểm tra này trong getAuthenticatedUser vì luồng tự xóa tài khoản
 * và thu hồi phiên vẫn phải hoạt động với tài khoản đã khóa.
 */
export const assertUserActive = (user: AccountStatusHolder): void => {
  if (!isUserActive(user)) {
    throw appError('ACCOUNT_NOT_ACTIVE');
  }
};
