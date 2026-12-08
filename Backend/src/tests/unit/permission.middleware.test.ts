import { describe, expect, it } from 'vitest';
import type { Request, Response } from 'express';
import { PERMISSION_CODES } from '../../constants/rbac';
import { createRequirePermission } from '../../middleware/requirePermission.factory';
import type { ResourceScope, UserAccessSnapshot } from '../../types/rbac';
import type { EffectivePermission } from '../../types/user';
import type { AppError } from '../../utils/AppError';

const permission = (
  code: string,
  scopeType: EffectivePermission['scopeType'],
  houseId: number | null = null,
): EffectivePermission => ({
  code,
  module: 'test',
  action: 'test',
  scopeType,
  houseId,
});

const snapshot = (
  status: UserAccessSnapshot['status'],
  permissions: EffectivePermission[],
): UserAccessSnapshot => ({
  userId: 1,
  status,
  permissions,
});

const runHandler = async (
  handler: ReturnType<ReturnType<typeof createRequirePermission>>,
  req: Request,
): Promise<{ error: AppError | null; req: Request }> => {
  let captured: AppError | null = null;

  const next = (error?: unknown): void => {
    captured = (error as AppError | undefined) ?? null;
  };

  await (handler(req, {} as Response, next) as unknown as Promise<void>);

  return { error: captured, req };
};

const makeRequest = (): Request =>
  ({
    auth: {
      userId: 1,
      sessionId: 10,
    },
  }) as unknown as Request;

describe('Permission middleware', () => {
  it('allows platform permission and attaches access snapshot', async () => {
    const access = snapshot('active', [
      permission(PERMISSION_CODES.ACCOUNTS_VIEW, 'platform'),
    ]);
    const requirePermission = createRequirePermission({ loadAccess: async () => access });

    const result = await runHandler(
      requirePermission(PERMISSION_CODES.ACCOUNTS_VIEW),
      makeRequest(),
    );

    expect(result.error).toBeNull();
    expect(result.req.rbac).toBe(access);
  });

  it('rejects missing permission with FORBIDDEN', async () => {
    const requirePermission = createRequirePermission({
      loadAccess: async () => snapshot('active', []),
    });

    const result = await runHandler(
      requirePermission(PERMISSION_CODES.ACCOUNTS_VIEW),
      makeRequest(),
    );

    expect(result.error?.code).toBe('FORBIDDEN');
  });

  it('rejects locked account with ACCOUNT_NOT_ACTIVE before permission', async () => {
    const requirePermission = createRequirePermission({
      loadAccess: async () =>
        snapshot('locked', [permission(PERMISSION_CODES.ACCOUNTS_VIEW, 'platform')]),
    });

    const result = await runHandler(
      requirePermission(PERMISSION_CODES.ACCOUNTS_VIEW),
      makeRequest(),
    );

    expect(result.error?.code).toBe('ACCOUNT_NOT_ACTIVE');
  });

  it('self grant requires resolver and checks ownership', async () => {
    const requirePermission = createRequirePermission({
      loadAccess: async () =>
        snapshot('active', [permission(PERMISSION_CODES.CONTRACT_VIEW, 'self')]),
    });

    const denied = await runHandler(
      requirePermission(PERMISSION_CODES.CONTRACT_VIEW),
      makeRequest(),
    );
    expect(denied.error?.code).toBe('FORBIDDEN');

    const allowed = await runHandler(
      requirePermission(PERMISSION_CODES.CONTRACT_VIEW, {
        resolveScope: async (): Promise<ResourceScope> => ({
          houseId: 1,
          ownerUserIds: [1],
          subjectUserIds: [],
        }),
      }),
      makeRequest(),
    );
    expect(allowed.error).toBeNull();

    const wrongOwner = await runHandler(
      requirePermission(PERMISSION_CODES.CONTRACT_VIEW, {
        resolveScope: async (): Promise<ResourceScope> => ({
          houseId: 1,
          ownerUserIds: [2],
          subjectUserIds: [3],
        }),
      }),
      makeRequest(),
    );
    expect(wrongOwner.error?.code).toBe('FORBIDDEN');
  });

  it('house grant requires matching houseId from resolver', async () => {
    const requirePermission = createRequirePermission({
      loadAccess: async () =>
        snapshot('active', [permission(PERMISSION_CODES.ROOM_MANAGE, 'house', 7)]),
    });

    const allowed = await runHandler(
      requirePermission(PERMISSION_CODES.ROOM_MANAGE, {
        resolveScope: async (): Promise<ResourceScope> => ({
          houseId: 7,
          ownerUserIds: [],
          subjectUserIds: [],
        }),
      }),
      makeRequest(),
    );
    expect(allowed.error).toBeNull();

    const denied = await runHandler(
      requirePermission(PERMISSION_CODES.ROOM_MANAGE, {
        resolveScope: async (): Promise<ResourceScope> => ({
          houseId: 8,
          ownerUserIds: [],
          subjectUserIds: [],
        }),
      }),
      makeRequest(),
    );
    expect(denied.error?.code).toBe('FORBIDDEN');
  });
});
