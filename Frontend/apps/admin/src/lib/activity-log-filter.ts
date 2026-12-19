import { ApiError } from "@repo/api-client";
import { PERMISSION_CODES } from "@repo/types";

export const ACTIVITY_LOG_PAGE_SIZE = 20;
export const ACTIVITY_LOG_SEARCH_MAX_LENGTH = 100;
export const ACTIVITY_LOG_FILTER_MAX_LENGTH = 50;
export const DEFAULT_ACTIVITY_LOG_RANGE = "7d" as const;

export type FixedActivityLogRange = "today" | "7d" | "30d";
export type ActivityLogRange = FixedActivityLogRange | "custom";

export const ACTIVITY_LOG_RANGE_OPTIONS: readonly {
  value: ActivityLogRange;
  label: string;
}[] = [
  { value: "today", label: "Hôm nay" },
  { value: "7d", label: "7 ngày" },
  { value: "30d", label: "30 ngày" },
  { value: "custom", label: "Tùy chọn" },
];

export const ACTIVITY_LOG_ACTION_SUGGESTIONS: readonly string[] = [
  "account.status_change",
  "account_deleted",
  "contract.create",
  "contract.terminate",
  "deposit.refund_transfer.confirm",
  "house.admin_hide",
  "house.admin_restore",
  "house.approve",
  "house.reject",
  "house.review.approve",
  "house.review.reject",
  "kyc.approve",
  "landlord.commission.update",
  "landlord.kyc.approve",
  "landlord.kyc.reinstate",
  "landlord.kyc.reject",
  "landlord.kyc.suspend",
  "listing.admin_hide",
  "listing.admin_restore",
  "listing.approve",
  "listing.reject",
  "listing_boost_price.update",
  "listing_package.update",
  "maintenance.assign",
  "maintenance.fixed",
  "payment.confirm",
  "payment.reject",
  "role.assign",
  "role.revoke",
  "role.update",
  "system.settings.updated",
  "user.login",
  "user.logout",
];

export const ACTIVITY_LOG_ENTITY_SUGGESTIONS: readonly string[] = [
  "app_settings",
  "bank_account",
  "bill",
  "contract",
  "contract_settlement",
  "deposit",
  "deposit_refund_transfer",
  "house",
  "landlord_profile",
  "listing",
  "listing_boost_price",
  "listing_package",
  "maintenance_request",
  "move_out_request",
  "payment",
  "rental_request",
  "report",
  "review",
  "role",
  "room",
  "service",
  "user",
  "user_identity",
  "user_role",
];

export const ACTIVITY_LOG_TIME_RANGE_ERROR =
  "Thời gian bắt đầu phải trước hoặc bằng thời gian kết thúc.";

const POSITIVE_INT_PATTERN = /^[1-9]\d*$/;
const DATE_TIME_LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const pad2 = (value: number): string => String(value).padStart(2, "0");

const shiftToVn = (date: Date): Date =>
  new Date(date.getTime() + VN_OFFSET_MS);

const startOfVnDay = (instant: Date): Date => {
  const vn = shiftToVn(instant);

  return new Date(
    Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate()) -
      VN_OFFSET_MS,
  );
};

export const parseActivityLogRange = (
  value: string | null,
): ActivityLogRange => {
  if (
    value === "today" ||
    value === "7d" ||
    value === "30d" ||
    value === "custom"
  ) {
    return value;
  }

  return DEFAULT_ACTIVITY_LOG_RANGE;
};

export const parsePage = (value: string | null): number => {
  if (value === null) return 1;

  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
};

export const parsePositiveInt = (value: string | null): number | undefined => {
  if (value === null || !POSITIVE_INT_PATTERN.test(value)) return undefined;

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) ? parsed : undefined;
};

export const parsePositiveIntInput = (
  raw: string,
): { value: number | undefined; error: string | null } => {
  const trimmed = raw.trim();

  if (trimmed === "") return { value: undefined, error: null };
  if (!POSITIVE_INT_PATTERN.test(trimmed)) {
    return { value: undefined, error: "ID phải là số nguyên dương." };
  }

  const parsed = Number(trimmed);

  return Number.isSafeInteger(parsed)
    ? { value: parsed, error: null }
    : { value: undefined, error: "ID phải là số nguyên dương." };
};

export const parseTextFilter = (
  value: string | null,
  maxLength: number,
): string => (value ?? "").trim().slice(0, maxLength);

export const parseVnDateTimeLocal = (value: string): Date | null => {
  const match = DATE_TIME_LOCAL_PATTERN.exec(value);

  if (match === null) return null;

  const year = Number(match[1] ?? "");
  const month = Number(match[2] ?? "");
  const day = Number(match[3] ?? "");
  const hour = Number(match[4] ?? "");
  const minute = Number(match[5] ?? "");
  const date = new Date(
    Date.UTC(year, month - 1, day, hour, minute) - VN_OFFSET_MS,
  );

  if (Number.isNaN(date.getTime())) return null;

  const vn = shiftToVn(date);
  const isValid =
    vn.getUTCFullYear() === year &&
    vn.getUTCMonth() === month - 1 &&
    vn.getUTCDate() === day &&
    vn.getUTCHours() === hour &&
    vn.getUTCMinutes() === minute;

  return isValid ? date : null;
};

export const normalizeDateTimeLocalValue = (
  value: string | null | undefined,
): string => {
  const trimmed = (value ?? "").trim();

  if (!DATE_TIME_LOCAL_PATTERN.test(trimmed)) return "";

  return parseVnDateTimeLocal(trimmed) === null ? "" : trimmed;
};

export const formatVnDateTimeLocal = (date: Date): string => {
  const vn = shiftToVn(date);

  return `${vn.getUTCFullYear()}-${pad2(vn.getUTCMonth() + 1)}-${pad2(vn.getUTCDate())}T${pad2(vn.getUTCHours())}:${pad2(vn.getUTCMinutes())}`;
};

export const formatActivityLogDateTime = (
  value: string | null | undefined,
): string => {
  if (value === null || value === undefined || value === "") return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  const vn = shiftToVn(date);

  return `${pad2(vn.getUTCDate())}/${pad2(vn.getUTCMonth() + 1)}/${vn.getUTCFullYear()} ${pad2(vn.getUTCHours())}:${pad2(vn.getUTCMinutes())}:${pad2(vn.getUTCSeconds())}`;
};

export const presetActivityLogRange = (
  range: FixedActivityLogRange,
  now: Date = new Date(),
): { from: string; to: string } => {
  const days = range === "today" ? 1 : range === "7d" ? 7 : 30;
  const todayStart = startOfVnDay(now);
  const from = new Date(todayStart.getTime() - (days - 1) * DAY_MS);
  const to = new Date(todayStart.getTime() + DAY_MS - 1);

  return { from: from.toISOString(), to: to.toISOString() };
};

export const seedCustomActivityLogRange = (
  range: ActivityLogRange,
): { from: string; to: string } => {
  const fixedRange: FixedActivityLogRange =
    range === "custom" ? DEFAULT_ACTIVITY_LOG_RANGE : range;
  const preset = presetActivityLogRange(fixedRange);

  return {
    from: formatVnDateTimeLocal(new Date(preset.from)),
    to: formatVnDateTimeLocal(new Date(preset.to)),
  };
};

export interface ActivityLogCustomRangeValidation {
  fromDate: Date | null;
  toDate: Date | null;
  fromError: string | null;
  toError: string | null;
}

export const validateActivityLogCustomRange = (
  from: string,
  to: string,
): ActivityLogCustomRangeValidation => {
  const fromDate = parseVnDateTimeLocal(from);
  const toDate = parseVnDateTimeLocal(to);
  let fromError: string | null = null;
  let toError: string | null = null;

  if (from === "") {
    fromError = "Vui lòng chọn thời gian bắt đầu.";
  } else if (fromDate === null) {
    fromError = "Thời gian bắt đầu không hợp lệ.";
  }

  if (to === "") {
    toError = "Vui lòng chọn thời gian kết thúc.";
  } else if (toDate === null) {
    toError = "Thời gian kết thúc không hợp lệ.";
  }

  if (
    fromError === null &&
    toError === null &&
    fromDate !== null &&
    toDate !== null &&
    fromDate.getTime() > toDate.getTime()
  ) {
    fromError = ACTIVITY_LOG_TIME_RANGE_ERROR;
  }

  return { fromDate, toDate, fromError, toError };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const detailHasPath = (details: unknown, path: string): boolean =>
  Array.isArray(details) &&
  details.some((item) => isRecord(item) && item.path === path);

export const getActivityLogFromFieldError = (
  error: unknown,
): string | undefined => {
  if (!(error instanceof ApiError)) return undefined;

  const isValidationError =
    error.status === 422 ||
    (error.status === 400 && error.code === "VALIDATION_ERROR");

  if (!isValidationError) return undefined;

  if (error.status === 422 || detailHasPath(error.details, "from")) {
    return ACTIVITY_LOG_TIME_RANGE_ERROR;
  }

  return undefined;
};

export interface ActivityLogEntityTarget {
  to: string;
  permission: string;
}

export const getActivityLogEntityTarget = (
  entityType: string | null,
  entityId: number | null,
): ActivityLogEntityTarget | null => {
  if (entityType === null || entityId === null || entityId <= 0) return null;

  if (entityType === "listing") {
    return {
      to: `/listings/${entityId}`,
      permission: PERMISSION_CODES.LISTING_MODERATE,
    };
  }

  if (entityType === "house") {
    return {
      to: `/houses/${entityId}`,
      permission: PERMISSION_CODES.HOUSE_REVIEW,
    };
  }

  if (entityType === "report") {
    return {
      to: `/reports/${entityId}`,
      permission: PERMISSION_CODES.REPORT_MODERATE,
    };
  }

  if (entityType === "user") {
    return {
      to: `/users/${entityId}`,
      permission: PERMISSION_CODES.ACCOUNTS_VIEW,
    };
  }

  return null;
};
