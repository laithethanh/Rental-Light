import { formatStatusLabel } from "@repo/formatters";
import type { AdminReport } from "@repo/types";

export type ReportStatus = AdminReport["status"];
export type ReportTargetType = AdminReport["targetType"];
export type ReportReason = AdminReport["reason"];
export type ReportTab = "all" | ReportStatus;

export const DEFAULT_REPORT_TAB: ReportTab = "open";
export const REPORT_PAGE_SIZE = 20;
export const REPORT_SEARCH_MAX_LENGTH = 100;

export const REPORT_STATUS_VALUES: readonly ReportStatus[] = [
  "open",
  "reviewing",
  "resolved",
  "dismissed",
];

export const REPORT_TARGET_TYPE_VALUES: readonly ReportTargetType[] = [
  "house",
  "room",
  "review",
  "user",
  "listing",
];

export const REPORT_REASON_VALUES: readonly ReportReason[] = [
  "fraud",
  "wrong_info",
  "inappropriate",
  "spam",
  "other",
];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  fraud: "Gian lận",
  wrong_info: "Thông tin sai",
  inappropriate: "Nội dung không phù hợp",
  spam: "Spam",
  other: "Khác",
};

export const REPORT_TARGET_TYPE_LABELS: Record<ReportTargetType, string> = {
  house: "Nhà",
  room: "Phòng",
  review: "Đánh giá",
  user: "Người dùng",
  listing: "Tin đăng",
};

export type ReportTone = "red" | "indigo" | "yellow" | "gray";

export const REPORT_REASON_TONES: Record<ReportReason, ReportTone> = {
  fraud: "red",
  wrong_info: "indigo",
  inappropriate: "yellow",
  spam: "gray",
  other: "gray",
};

export const REPORT_TARGET_TYPE_OPTIONS = REPORT_TARGET_TYPE_VALUES.map(
  (value) => ({
    value,
    label: REPORT_TARGET_TYPE_LABELS[value],
  }),
);

export const REPORT_REASON_OPTIONS = REPORT_REASON_VALUES.map((value) => ({
  value,
  label: REPORT_REASON_LABELS[value],
}));

export const REPORT_TABS: ReadonlyArray<{ value: ReportTab; label: string }> = [
  { value: "all", label: "Tất cả" },
  ...REPORT_STATUS_VALUES.map((status) => ({
    value: status,
    label: formatStatusLabel("report", status),
  })),
];

export const REPORT_EMPTY_COPY: Record<
  ReportTab,
  { title: string; description: string }
> = {
  all: {
    title: "Chưa có báo cáo nào",
    description: "Báo cáo vi phạm từ người dùng sẽ xuất hiện ở đây.",
  },
  open: {
    title: "Không có báo cáo mới",
    description: "Tất cả báo cáo vi phạm đã được tiếp nhận xử lý.",
  },
  reviewing: {
    title: "Không có báo cáo đang xử lý",
    description: "Chưa có báo cáo nào đang được xem xét.",
  },
  resolved: {
    title: "Không có báo cáo đã giải quyết",
    description: "Chưa có báo cáo nào được đánh dấu đã giải quyết.",
  },
  dismissed: {
    title: "Không có báo cáo đã bỏ qua",
    description: "Chưa có báo cáo nào bị bỏ qua.",
  },
};

const isOneOf = <T extends string>(
  values: readonly T[],
  value: string,
): value is T => (values as readonly string[]).includes(value);

export const isReportStatus = (value: string): value is ReportStatus =>
  isOneOf(REPORT_STATUS_VALUES, value);

export const isReportTargetType = (value: string): value is ReportTargetType =>
  isOneOf(REPORT_TARGET_TYPE_VALUES, value);

export const isReportReason = (value: string): value is ReportReason =>
  isOneOf(REPORT_REASON_VALUES, value);

export const parseReportTab = (value: string | null): ReportTab => {
  if (value === "all") return "all";

  return value !== null && isReportStatus(value) ? value : DEFAULT_REPORT_TAB;
};

export const parseReportTargetType = (
  value: string | null,
): ReportTargetType | "" =>
  value !== null && isReportTargetType(value) ? value : "";

export const parseReportReason = (value: string | null): ReportReason | "" =>
  value !== null && isReportReason(value) ? value : "";
