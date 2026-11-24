import type { RoleAttributes, UserAttributes } from '../models';
import type { PublicUser, RoleSummary } from '../types/user';

type PublicUserSource = Pick<
  UserAttributes,
  | 'id'
  | 'fullName'
  | 'phone'
  | 'email'
  | 'status'
  | 'phoneVerifiedAt'
  | 'emailVerifiedAt'
  | 'lastLoginAt'
  | 'createdAt'
  | 'updatedAt'
>;

export const toPublicUser = (
  user: PublicUserSource,
  avatar: string | null,
): PublicUser => ({
  id: user.id,
  fullName: user.fullName,
  phone: user.phone,
  email: user.email,
  avatar,
  status: user.status,
  phoneVerifiedAt: user.phoneVerifiedAt,
  emailVerifiedAt: user.emailVerifiedAt,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export const toRoleSummary = (
  role: Pick<RoleAttributes, 'name' | 'displayName' | 'scopeType'>,
  houseId: number | null,
): RoleSummary => ({
  name: role.name,
  displayName: role.displayName,
  scopeType: role.scopeType,
  houseId,
});
