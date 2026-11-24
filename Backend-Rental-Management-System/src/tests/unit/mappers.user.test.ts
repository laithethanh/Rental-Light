import { describe, expect, it } from 'vitest';
import type { RoleAttributes, UserAttributes } from '../../models';
import { toPublicUser, toRoleSummary } from '../../mappers/user.mapper';

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const updatedAt = new Date('2026-01-02T00:00:00.000Z');

const userSource = (): UserAttributes & { password: string; statusBeforeLock: string } =>
  ({
    id: 7,
    fullName: 'Nguyen Van A',
    phone: '+84901234567',
    email: 'a@example.com',
    avatarMediaId: null,
    password: '$argon2id$secret-hash',
    status: 'active',
    statusBeforeLock: 'active',
    phoneVerifiedAt: createdAt,
    emailVerifiedAt: null,
    lastLoginAt: createdAt,
    failedLoginCount: 3,
    lockedUntil: null,
    deletedAt: null,
    createdAt,
    updatedAt,
  }) as unknown as UserAttributes & { password: string; statusBeforeLock: string };

describe('User mapper', () => {
  it('chỉ trả về các trường công khai', () => {
    const result = toPublicUser(userSource(), 'https://cdn.example.com/avatar.webp');

    expect(result).toEqual({
      id: 7,
      fullName: 'Nguyen Van A',
      phone: '+84901234567',
      email: 'a@example.com',
      avatar: 'https://cdn.example.com/avatar.webp',
      status: 'active',
      phoneVerifiedAt: createdAt,
      emailVerifiedAt: null,
      lastLoginAt: createdAt,
      createdAt,
      updatedAt,
    });
    expect(result).not.toHaveProperty('password');
    expect(result).not.toHaveProperty('statusBeforeLock');
    expect(result).not.toHaveProperty('failedLoginCount');
    expect(result).not.toHaveProperty('lockedUntil');
    expect(result).not.toHaveProperty('deletedAt');
  });

  it('ánh xạ tóm tắt vai trò kèm houseId', () => {
    const role = {
      name: 'house_manager',
      displayName: 'Quản lý nhà',
      scopeType: 'house',
    } as RoleAttributes;

    expect(toRoleSummary(role, 12)).toEqual({
      name: 'house_manager',
      displayName: 'Quản lý nhà',
      scopeType: 'house',
      houseId: 12,
    });
    expect(toRoleSummary(role, null).houseId).toBeNull();
  });
});
