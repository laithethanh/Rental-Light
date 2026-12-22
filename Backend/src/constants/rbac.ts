export const PERMISSION_CODES = {
  ACCOUNTS_VIEW: 'accounts:view',
  ACCOUNTS_UPDATE: 'accounts:update',
  ACCOUNTS_MANAGE_OTHERS: 'accounts:manage_others',
  ACCOUNTS_KYC_APPROVE: 'accounts:kyc_approve',
  ACCOUNTS_KYC_REJECT: 'accounts:kyc_reject',
  ROLE_VIEW: 'role:view',
  ROLE_ASSIGN: 'role:assign',
  HOUSE_VIEW: 'house:view',
  HOUSE_CREATE: 'house:create',
  HOUSE_UPDATE: 'house:update',
  HOUSE_REVIEW: 'house:review',
  ROOM_VIEW: 'room:view',
  ROOM_MANAGE: 'room:manage',
  SERVICE_VIEW: 'service:view',
  SERVICE_MANAGE: 'service:manage',
  METER_RECORD: 'meter:record',
  REQUEST_CREATE: 'request:create',
  REQUEST_VIEW: 'request:view',
  REQUEST_HANDLE: 'request:handle',
  DEPOSIT_CREATE: 'deposit:create',
  DEPOSIT_VIEW: 'deposit:view',
  DEPOSIT_MANAGE: 'deposit:manage',
  CONTRACT_VIEW: 'contract:view',
  CONTRACT_MANAGE: 'contract:manage',
  MOVE_OUT_CREATE: 'move_out:create',
  MOVE_OUT_HANDLE: 'move_out:handle',
  SETTLEMENT_MANAGE: 'settlement:manage',
  BILL_VIEW: 'bill:view',
  BILL_MANAGE: 'bill:manage',
  PAYMENT_CREATE: 'payment:create',
  PAYMENT_VIEW: 'payment:view',
  PAYMENT_CONFIRM: 'payment:confirm',
  PAYMENT_REFUND: 'payment:refund',
  PAYOUT_VIEW: 'payout:view',
  PAYOUT_MANAGE: 'payout:manage',
  MAINTENANCE_CREATE: 'maintenance:create',
  MAINTENANCE_VIEW: 'maintenance:view',
  MAINTENANCE_MANAGE: 'maintenance:manage',
  REVIEW_CREATE: 'review:create',
  REVIEW_REPLY: 'review:reply',
  REVIEW_MODERATE: 'review:moderate',
  REPORT_CREATE: 'report:create',
  REPORT_MODERATE: 'report:moderate',
  CHAT_USE: 'chat:use',
  LISTING_CREATE: 'listing:create',
  LISTING_UPDATE: 'listing:update',
  LISTING_VIEW: 'listing:view',
  LISTING_MODERATE: 'listing:moderate',
  LISTING_PRICE_MANAGE: 'listing:price_manage',
  SUBSCRIPTION_MANAGE: 'subscription:manage',
  SUBSCRIPTION_VIEW: 'subscription:view',
  SYSTEM_REPORT_VIEW: 'system:report_view',
  SYSTEM_LOG_VIEW: 'system:log_view',
  SYSTEM_SETTINGS: 'system:settings',
} as const;

export type PermissionCode = (typeof PERMISSION_CODES)[keyof typeof PERMISSION_CODES];

export const ROLE_NAMES = {
  ADMIN: 'admin',
  LANDLORD: 'landlord',
  TENANT: 'tenant',
} as const;

export type RoleName = (typeof ROLE_NAMES)[keyof typeof ROLE_NAMES];

export const ADMIN_ROLE_NAME = ROLE_NAMES.ADMIN;

/**
 * Mỗi tài khoản chỉ giữ duy nhất một vai trò, ứng với một cổng (tenant | landlord | admin).
 * Cổng được suy ra từ vai trò đang hoạt động, không lưu cột riêng.
 */
export const CLIENT_APPS = ['tenant', 'landlord', 'admin'] as const;
export type ClientApp = (typeof CLIENT_APPS)[number];

export const CLIENT_APP_ROLE_NAMES: Readonly<Record<ClientApp, readonly RoleName[]>> = {
  tenant: [ROLE_NAMES.TENANT],
  landlord: [ROLE_NAMES.LANDLORD],
  admin: [ROLE_NAMES.ADMIN],
};

export const normalizeClientApp = (value: unknown): ClientApp | null => {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';

  return (CLIENT_APPS as readonly string[]).includes(normalized)
    ? (normalized as ClientApp)
    : null;
};

export const portalOfRoleName = (roleName: string): ClientApp | null => {
  for (const app of CLIENT_APPS) {
    if (CLIENT_APP_ROLE_NAMES[app].includes(roleName as RoleName)) {
      return app;
    }
  }

  return null;
};

/**
 * Trả về cổng duy nhất của tập vai trò; `mixed` nếu tài khoản đang giữ vai trò
 * của nhiều cổng; `null` nếu chưa có vai trò nào (tài khoản mới/không vai trò).
 */
export const portalOfRoles = (roleNames: readonly string[]): ClientApp | 'mixed' | null => {
  const portals = new Set<ClientApp>();

  for (const roleName of roleNames) {
    const portal = portalOfRoleName(roleName);

    if (portal !== null) {
      portals.add(portal);
    }
  }

  if (portals.size === 0) {
    return null;
  }

  return portals.size === 1 ? [...portals][0] : 'mixed';
};