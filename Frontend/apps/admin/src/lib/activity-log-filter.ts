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

export const ACTIVITY_LOG_ACTION_LABELS: Readonly<Record<string, string>> = {
  "account.status_change": "Đổi trạng thái tài khoản",
  account_deleted: "Xóa tài khoản",
  "bank_account.create": "Thêm tài khoản ngân hàng",
  "bank_account.deactivate": "Ngừng tài khoản ngân hàng",
  "bank_account.set_default": "Đặt tài khoản nhận tiền mặc định",
  "bank_account.update": "Cập nhật tài khoản ngân hàng",
  "bill.cancel": "Hủy hóa đơn",
  "bill.create_adhoc": "Tạo hóa đơn phát sinh",
  "bill.generate": "Tạo hóa đơn",
  "bill.issue": "Phát hành hóa đơn",
  "bill.overdue": "Hóa đơn quá hạn",
  "bill.update": "Cập nhật hóa đơn",
  contact_changed: "Đổi thông tin liên hệ",
  contact_verified: "Xác minh thông tin liên hệ",
  "contract.activate": "Kích hoạt hợp đồng",
  "contract.cancel": "Hủy hợp đồng",
  "contract.create": "Tạo hợp đồng",
  "contract.expire": "Hợp đồng hết hạn",
  "contract.extend": "Gia hạn hợp đồng",
  "contract.finish": "Kết thúc hợp đồng",
  "contract.handover_create": "Tạo biên bản bàn giao",
  "contract.handover_sign": "Ký biên bản bàn giao",
  "contract.liquidate": "Thanh lý hợp đồng",
  "contract.occupant_add": "Thêm người ở ghép",
  "contract.occupant_move_out": "Người ở ghép rời đi",
  "contract.occupant_residence": "Cập nhật tạm trú người ở ghép",
  "contract.occupant_update": "Cập nhật người ở ghép",
  "contract.rent_change": "Đổi giá thuê",
  "contract.send_for_signature": "Gửi hợp đồng chờ ký",
  "contract.terminate": "Chấm dứt hợp đồng",
  "contract.update": "Cập nhật hợp đồng",
  "contract.upload_signed": "Tải hợp đồng đã ký",
  "deposit.cancel": "Hủy cọc",
  "deposit.create": "Tạo cọc giữ chỗ",
  "deposit.forfeit": "Tịch thu cọc",
  "deposit.refund_transfer.confirm": "Xác nhận hoàn cọc",
  "deposit.refund_transfer.create": "Tạo lệnh hoàn cọc",
  "house.admin_hide": "Admin ẩn nhà",
  "house.admin_restore": "Admin khôi phục nhà",
  "house.approve": "Duyệt nhà",
  "house.create": "Tạo nhà",
  "house.delete": "Xóa nhà",
  "house.payment_settings.update": "Cập nhật cài đặt thanh toán nhà",
  "house.reject": "Từ chối nhà",
  "house.review.approve": "Duyệt nhà",
  "house.review.reject": "Từ chối nhà",
  "house.submit_review": "Gửi nhà chờ duyệt",
  "house.update": "Cập nhật nhà",
  "identity.update": "Cập nhật CCCD",
  "kyc.approve": "Duyệt KYC",
  "landlord.apply": "Đăng ký làm chủ trọ",
  "landlord.commission.update": "Đổi hoa hồng chủ trọ",
  "landlord.kyc.approve": "Duyệt KYC chủ trọ",
  "landlord.kyc.reinstate": "Mở khóa KYC chủ trọ",
  "landlord.kyc.reject": "Từ chối KYC chủ trọ",
  "landlord.kyc.suspend": "Tạm khóa KYC chủ trọ",
  "landlord.profile.update": "Cập nhật hồ sơ chủ trọ",
  "landlord.reapply": "Nộp lại hồ sơ chủ trọ",
  "listing.admin_hide": "Admin ẩn tin",
  "listing.admin_restore": "Admin khôi phục tin",
  "listing.approve": "Duyệt tin",
  "listing.reject": "Từ chối tin",
  "listing.vip_auto_publish": "Tự động đăng tin VIP",
  "listing_boost_price.update": "Cập nhật giá đẩy tin",
  "listing_package.update": "Cập nhật gói tin",
  "maintenance.assign": "Phân công sửa chữa",
  "maintenance.fixed": "Đã sửa chữa xong",
  "maintenance.request.assign": "Phân công sửa chữa",
  "maintenance.request.cancel": "Hủy yêu cầu sửa chữa",
  "maintenance.request.charge": "Tính phí sửa chữa",
  "maintenance.request.comment": "Bình luận sửa chữa",
  "maintenance.request.create": "Tạo yêu cầu sửa chữa",
  "maintenance.request.status": "Đổi trạng thái sửa chữa",
  "move_out.request.approve": "Duyệt trả phòng",
  "move_out.request.cancel": "Hủy yêu cầu trả phòng",
  "move_out.request.create": "Tạo yêu cầu trả phòng",
  "move_out.request.reject": "Từ chối trả phòng",
  "payment.cancel": "Hủy thanh toán",
  "payment.cash": "Ghi nhận thanh toán tiền mặt",
  "payment.confirm": "Xác nhận thanh toán",
  "payment.create": "Tạo thanh toán",
  "payment.reject": "Từ chối thanh toán",
  "rental_request.accept_occupant": "Chấp nhận người ở ghép",
  "report.dismiss": "Bỏ qua báo cáo",
  "report.resolve": "Xử lý báo cáo",
  "report.reviewing": "Tiếp nhận báo cáo",
  "review.hide": "Ẩn đánh giá",
  "review.show": "Hiện đánh giá",
  "role.assign": "Gán vai trò",
  "role.revoke": "Thu hồi vai trò",
  "role.update": "Cập nhật vai trò",
  "room.create": "Tạo phòng",
  "room.delete": "Ẩn phòng",
  "room.services.replace": "Cập nhật dịch vụ phòng",
  "room.status.update": "Đổi trạng thái phòng",
  "room.update": "Cập nhật phòng",
  "service.create": "Tạo dịch vụ",
  "service.deactivate": "Ngừng dịch vụ",
  "service.price_change": "Đổi giá dịch vụ",
  "service.update": "Cập nhật dịch vụ",
  "settlement.complete": "Hoàn tất quyết toán",
  "settlement.confirm": "Xác nhận quyết toán",
  "settlement.create": "Tạo quyết toán",
  "settlement.update": "Cập nhật quyết toán",
  "system.settings.updated": "Cập nhật cấu hình hệ thống",
  "user.login": "Đăng nhập",
  "user.logout": "Đăng xuất",
};

export const ACTIVITY_LOG_ENTITY_LABELS: Readonly<Record<string, string>> = {
  app_settings: "Cấu hình hệ thống",
  bank_account: "Tài khoản ngân hàng",
  bill: "Hóa đơn",
  contract: "Hợp đồng",
  contract_settlement: "Quyết toán hợp đồng",
  deposit: "Cọc giữ chỗ",
  deposit_refund_transfer: "Lệnh hoàn cọc",
  house: "Nhà",
  landlord_profile: "Hồ sơ chủ trọ",
  listing: "Tin đăng",
  listing_boost_price: "Giá đẩy tin",
  listing_package: "Gói tin",
  maintenance_request: "Yêu cầu sửa chữa",
  move_out_request: "Yêu cầu trả phòng",
  payment: "Thanh toán",
  rental_request: "Yêu cầu thuê",
  report: "Báo cáo",
  review: "Đánh giá",
  role: "Vai trò",
  room: "Phòng",
  service: "Dịch vụ",
  user: "Người dùng",
  user_identity: "CCCD",
  user_role: "Vai trò người dùng",
};

const toLabelOptions = (
  labels: Readonly<Record<string, string>>,
): readonly { value: string; label: string }[] =>
  Object.entries(labels)
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "vi"));

export const ACTIVITY_LOG_ACTION_OPTIONS = toLabelOptions(
  ACTIVITY_LOG_ACTION_LABELS,
);

export const ACTIVITY_LOG_ENTITY_OPTIONS = toLabelOptions(
  ACTIVITY_LOG_ENTITY_LABELS,
);

export const getActivityLogActionLabel = (code: string): string =>
  ACTIVITY_LOG_ACTION_LABELS[code] ?? code;

export const getActivityLogEntityLabel = (code: string): string =>
  ACTIVITY_LOG_ENTITY_LABELS[code] ?? code;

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
