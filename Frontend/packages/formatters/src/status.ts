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
  canceled: { label: "Đã hủy", variant: "gray" },
};

const PAYMENT: Record<string, StatusMeta> = {
  pending: { label: "Chờ thanh toán", variant: "yellow" },
  awaiting_confirmation: { label: "Chờ xác nhận", variant: "indigo" },
  success: { label: "Đã thanh toán", variant: "green" },
  failed: { label: "Thất bại", variant: "red" },
  canceled: { label: "Đã hủy", variant: "gray" },
  refunded: { label: "Đã hoàn tiền", variant: "indigo" },
};

const CONTRACT: Record<string, StatusMeta> = {
  draft: { label: "Bản nháp", variant: "gray" },
  pending_signature: { label: "Chờ ký", variant: "yellow" },
  active: { label: "Đang hiệu lực", variant: "green" },
  finished: { label: "Đã kết thúc", variant: "gray" },
  terminated: { label: "Đã chấm dứt", variant: "red" },
  liquidated: { label: "Đã thanh lý", variant: "gray" },
};

const RENTAL_REQUEST: Record<string, StatusMeta> = {
  pending: { label: "Chờ duyệt", variant: "yellow" },
  confirmed: { label: "Đã xác nhận", variant: "indigo" },
  rejected: { label: "Bị từ chối", variant: "red" },
  canceled: { label: "Đã hủy", variant: "gray" },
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
  canceled: { label: "Đã hủy", variant: "gray" },
};

const MOVE_OUT: Record<string, StatusMeta> = {
  pending: { label: "Chờ duyệt", variant: "yellow" },
  approved: { label: "Đã duyệt", variant: "indigo" },
  rejected: { label: "Bị từ chối", variant: "red" },
  canceled: { label: "Đã hủy", variant: "gray" },
  completed: { label: "Hoàn tất", variant: "green" },
};

const MAINTENANCE: Record<string, StatusMeta> = {
  open: { label: "Mới gửi", variant: "yellow" },
  assigned: { label: "Đã phân công", variant: "indigo" },
  processing: { label: "Đang xử lý", variant: "indigo" },
  fixed: { label: "Đã sửa xong", variant: "green" },
  rejected: { label: "Bị từ chối", variant: "red" },
  canceled: { label: "Đã hủy", variant: "gray" },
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
  canceled: { label: "Đã hủy", variant: "gray" },
};

const LISTING: Record<string, StatusMeta> = {
  draft: { label: "Bản nháp", variant: "gray" },
  pending_payment: { label: "Chờ thanh toán", variant: "yellow" },
  pending_review: { label: "Chờ duyệt", variant: "indigo" },
  published: { label: "Đã đăng", variant: "green" },
  rejected: { label: "Bị từ chối", variant: "red" },
  expired: { label: "Hết hạn", variant: "gray" },
  hidden: { label: "Đã ẩn", variant: "gray" },
  canceled: { label: "Đã hủy", variant: "gray" },
};

const LISTING_ORDER: Record<string, StatusMeta> = {
  pending: { label: "Chờ thanh toán", variant: "yellow" },
  success: { label: "Thành công", variant: "green" },
  failed: { label: "Thất bại", variant: "red" },
  canceled: { label: "Đã hủy", variant: "gray" },
};

const LISTING_PACKAGE: Record<string, StatusMeta> = {
  active: { label: "Đang bán", variant: "green" },
  inactive: { label: "Tạm ẩn", variant: "gray" },
};

const SUBSCRIPTION: Record<string, StatusMeta> = {
  active: { label: "Đang hoạt động", variant: "green" },
  warning: { label: "Sắp đến hạn", variant: "yellow" },
  locked: { label: "Đã khóa", variant: "red" },
  canceled: { label: "Đã hủy", variant: "gray" },
};

const SUBSCRIPTION_INVOICE: Record<string, StatusMeta> = {
  pending: { label: "Chờ thanh toán", variant: "yellow" },
  paid: { label: "Đã thanh toán", variant: "green" },
  overdue: { label: "Quá hạn", variant: "red" },
  canceled: { label: "Đã hủy", variant: "gray" },
};

const LANDLORD_KYC: Record<string, StatusMeta> = {
  pending: { label: "Chờ duyệt", variant: "yellow" },
  approved: { label: "Đã duyệt", variant: "green" },
  rejected: { label: "Bị từ chối", variant: "red" },
  suspended: { label: "Tạm khóa", variant: "gray" },
};

const USER: Record<string, StatusMeta> = {
  active: { label: "Hoạt động", variant: "green" },
  locked: { label: "Đã khóa", variant: "red" },
};

const REPORT: Record<string, StatusMeta> = {
  open: { label: "Mới", variant: "yellow" },
  reviewing: { label: "Đang xử lý", variant: "indigo" },
  resolved: { label: "Đã giải quyết", variant: "green" },
  dismissed: { label: "Đã bỏ qua", variant: "gray" },
};

const REVIEW: Record<string, StatusMeta> = {
  visible: { label: "Hiển thị", variant: "green" },
  hidden: { label: "Đang ẩn", variant: "gray" },
};

const PAYMENT_REFUND: Record<string, StatusMeta> = {
  pending: { label: "Chờ xử lý", variant: "yellow" },
  processing: { label: "Đang xử lý", variant: "indigo" },
  success: { label: "Đã hoàn tiền", variant: "green" },
  failed: { label: "Thất bại", variant: "red" },
  canceled: { label: "Đã hủy", variant: "gray" },
};

const LANDLORD_PAYOUT: Record<string, StatusMeta> = {
  pending: { label: "Chờ xử lý", variant: "yellow" },
  processing: { label: "Đang chuyển", variant: "indigo" },
  paid: { label: "Đã chi trả", variant: "green" },
  failed: { label: "Thất bại", variant: "red" },
  canceled: { label: "Đã hủy", variant: "gray" },
};

const PAYOUT_RECOVERY: Record<string, StatusMeta> = {
  pending: { label: "Chờ thu hồi", variant: "yellow" },
  recovered: { label: "Đã thu đủ", variant: "green" },
  failed: { label: "Thất bại", variant: "red" },
  canceled: { label: "Đã hủy", variant: "gray" },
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
  listing: LISTING,
  listing_order: LISTING_ORDER,
  listing_package: LISTING_PACKAGE,
  subscription: SUBSCRIPTION,
  subscription_invoice: SUBSCRIPTION_INVOICE,
  landlord_kyc: LANDLORD_KYC,
  user: USER,
  report: REPORT,
  review: REVIEW,
  payment_refund: PAYMENT_REFUND,
  landlord_payout: LANDLORD_PAYOUT,
  payout_recovery: PAYOUT_RECOVERY,
};

export function getStatusMeta(domain: StatusDomain, status: string): StatusMeta {
  return REGISTRY[domain][status] ?? UNKNOWN;
}

export function formatStatusLabel(domain: StatusDomain, status: string): string {
  return getStatusMeta(domain, status).label;
}
