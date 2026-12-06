export const PERMISSION_CODES = {
  ACCOUNTS_VIEW: 'accounts:view',
  ACCOUNTS_UPDATE: 'accounts:update',
  ACCOUNTS_MANAGE_OTHERS: 'accounts:manage_others',
  ACCOUNTS_KYC_APPROVE: 'accounts:kyc_approve',
  ACCOUNTS_KYC_REJECT: 'accounts:kyc_reject',
  ROLE_VIEW: 'role:view',
  ROLE_ASSIGN: 'role:assign',
  STAFF_MANAGE: 'staff:manage',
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
  SYSTEM_REPORT_VIEW: 'system:report_view',
  SYSTEM_LOG_VIEW: 'system:log_view',
  SYSTEM_SETTINGS: 'system:settings',
} as const;

export type PermissionCode = (typeof PERMISSION_CODES)[keyof typeof PERMISSION_CODES];

export const ROLE_NAMES = {
  ADMIN: 'admin',
  LANDLORD_MANAGER: 'landlord_manager',
  TENANT: 'tenant',
  HOUSE_MANAGER: 'house_manager',
  HOUSE_CARETAKER: 'house_caretaker',
  HOUSE_ACCOUNTANT: 'house_accountant',
} as const;

export type RoleName = (typeof ROLE_NAMES)[keyof typeof ROLE_NAMES];

export const STAFF_ASSIGNABLE_ROLE_NAMES: readonly RoleName[] = [
  ROLE_NAMES.HOUSE_MANAGER,
  ROLE_NAMES.HOUSE_CARETAKER,
  ROLE_NAMES.HOUSE_ACCOUNTANT,
];

export const ADMIN_ROLE_NAME = ROLE_NAMES.ADMIN;