import { toPublicUser } from '../mappers/user.mapper';
import type { PublicUser, RoleSummary } from '../types/user';
import { withTransactionRetry } from '../utils/transaction';
import { assertUserActive } from '../utils/userStatus';
import type { UpdateMeInput } from '../validators/me.validator';
import { getActiveRoleAssignments } from './rbac.service';
import { getAuthenticatedUser } from './user.service';

export interface MyProfileResult {
  user: PublicUser;
  roles: RoleSummary[];
}

export const getMyProfile = async (userId: number): Promise<MyProfileResult> => {
  const user = await getAuthenticatedUser(userId);
  const roles = await getActiveRoleAssignments(userId);

  return {
    user: toPublicUser(user),
    roles,
  };
};

export const updateMyProfile = async (
  userId: number,
  input: UpdateMeInput,
): Promise<PublicUser> => {
  const user = await withTransactionRetry(async (transaction) => {
    // Cùng thứ tự khoá với luồng xoá tài khoản (users) để tránh ghi đè dữ liệu
    // đã bị ẩn danh và để kiểm tra trạng thái trên bản ghi mới nhất.
    const lockedUser = await getAuthenticatedUser(userId, {
      transaction,
      lockForUpdate: true,
    });
    assertUserActive(lockedUser);

    await lockedUser.update(
      {
        ...(input.fullName === undefined ? {} : { fullName: input.fullName }),
        ...(input.avatar === undefined ? {} : { avatar: input.avatar }),
      },
      { transaction },
    );

    return lockedUser;
  });

  return toPublicUser(user);
};
