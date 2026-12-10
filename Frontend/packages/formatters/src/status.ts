import type { StatusDomain, StatusVariant } from "@repo/types";

export interface StatusMeta {
  label: string;
  variant: StatusVariant;
}

const UNKNOWN: StatusMeta = { label: "Không rõ", variant: "gray" };

const BILL: Record<string, StatusMeta> = {
  draft: { label: "Bản nháp", variant: "gray" },
  unpaid: { label: "Chưa thanh toán", variant: "yellow" },
  partial: { label: "Thanh toán một phần", variant: "yellow" },
  paid: { label: "Đã thanh toán", variant: "green" },
  overdue: { label: "Quá hạn", variant: "red" },
  canceled: { label: "Đã huỷ", variant: "gray" },
};

const PAYMENT: Record<string, StatusMeta> = {
  pending: { label: "Chờ thanh toán", variant: "yellow" },
  awaiting_confirmation: { label: "Chờ xác nhận", variant: "indigo" },
  success: { label: "Đã thanh toán", variant: "green" },
  failed: { label: "Thất bại", variant: "red" },
  canceled: { label: "Đã huỷ", variant: "gray" },
  refunded: { label: "Đã hoàn tiền", variant: "indigo" },
};

const CONTRACT: Record<string, StatusMeta> = {
  draft: { label: "Bản nháp", variant: "gray" },
  pending_signature: { label: "Chờ ký", variant: "yellow" },
  active: { label: "Đang hiệu lực", variant: "green" },
  finished: { label: "Đã hết hạn", variant: "indigo" },
  terminated: { label: "Đã chấm dứt", variant: "red" },
  liquidated: { label: "Đã thanh lý", variant: "gray" },
};

const RENTAL_REQUEST: Record<string, StatusMeta> = {
  pending: { label: "Chờ duyệt", variant: "yellow" },
  confirmed: { label: "Đã xác nhận", variant: "indigo" },
  rejected: { label: "Bị từ chối", variant: "red" },
  canceled: { label: "Đã huỷ", variant: "gray" },
  viewed: { label: "Đã xem phòng", variant: "indigo" },
  no_show: { label: "Không đến", variant: "gray" },
  completed: { label: "Hoàn tất", variant: "green" },
};

const DEPOSIT: Record<string, StatusMeta> = {
  pending: { label: "Chờ thanh toán", variant: "yellow" },
  held: { label: "Đang giữ cọc", variant: "indigo" },
  converted: { label: "Đã chuyển hợp đồng", variant: "green" },
  refunded: { label: "Đã hoàn cọc", variant: "green" },
  forfeited: { label: "Đã mất cọc", variant: "red" },
  expired: { label: "Hết hạn", variant: "gray" },
  canceled: { label: "Đã huỷ", variant: "gray" },
};

const MOVE_OUT: Record<string, StatusMeta> = {
  pending: { label: "Chờ duyệt", variant: "yellow" },
  approved: { label: "Đã duyệt", variant: "indigo" },
  rejected: { label: "Bị từ chối", variant: "red" },
  canceled: { label: "Đã huỷ", variant: "gray" },
  completed: { label: "Hoàn tất", variant: "green" },
};

const MAINTENANCE: Record<string, StatusMeta> = {
  open: { label: "Mới gửi", variant: "yellow" },
  assigned: { label: "Đã phân công", variant: "indigo" },
  processing: { label: "Đang xử lý", variant: "indigo" },
  fixed: { label: "Đã sửa xong", variant: "green" },
  rejected: { label: "Bị từ chối", variant: "red" },
  canceled: { label: "Đã huỷ", variant: "gray" },
};

const MAINTENANCE_PRIORITY: Record<string, StatusMeta> = {
  low: { label: "Thấp", variant: "gray" },
  medium: { label: "Trung bình", variant: "indigo" },
  high: { label: "Cao", variant: "yellow" },
  urgent: { label: "Khẩn cấp", variant: "red" },
};

const SETTLEMENT: Record<string, StatusMeta> = {
  draft: { label: "Đang lập", variant: "yellow" },
  confirmed: { label: "Đã xác nhận", variant: "indigo" },
  completed: { label: "Đã quyết toán", variant: "green" },
};

const REFUND_TRANSFER: Record<string, StatusMeta> = {
  pending: { label: "Chờ chuyển", variant: "yellow" },
  success: { label: "Đã chuyển", variant: "green" },
  failed: { label: "Thất bại", variant: "red" },
  canceled: { label: "Đã huỷ", variant: "gray" },
};

const REGISTRY: Record<StatusDomain, Record<string, StatusMeta>> = {
  bill: BILL,
  payment: PAYMENT,
  contract: CONTRACT,
  rental_request: RENTAL_REQUEST,
  deposit: DEPOSIT,
  move_out: MOVE_OUT,
  maintenance: MAINTENANCE,
  maintenance_priority: MAINTENANCE_PRIORITY,
  settlement: SETTLEMENT,
  refund_transfer: REFUND_TRANSFER,
};

export function getStatusMeta(domain: StatusDomain, status: string): StatusMeta {
  return REGISTRY[domain][status] ?? UNKNOWN;
}

export function formatStatusLabel(domain: StatusDomain, status: string): string {
  return getStatusMeta(domain, status).label;
}
