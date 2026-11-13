import { toPublicUser } from '../mappers/user.mapper';
import type { PublicUser, RoleSummary } from '../types/user';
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
  const user = await getAuthenticatedUser(userId);

  await user.update({
    ...(input.fullName === undefined ? {} : { fullName: input.fullName }),
    ...(input.avatar === undefined ? {} : { avatar: input.avatar }),
  });

  return toPublicUser(user);
};
