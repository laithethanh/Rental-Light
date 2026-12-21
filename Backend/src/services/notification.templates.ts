import type { NotificationChannel, NotificationType } from '../models';
import { formatVietnamDateTime } from '../utils/dateTime';
import { formatVnd } from '../utils/money';

export interface RentalRequestNotificationPayload {
  roomNumber: string;
  houseName: string;
  appointmentDate: Date;
  rejectReason?: string | null;
}

export interface DepositNotificationPayload {
  roomNumber: string;
  houseName: string;
  amount: string;
  reason?: string | null;
}

export interface PaymentNotificationPayload {
  roomNumber: string;
  houseName: string;
  amount: string;
  reason?: string | null;
}

export interface BillNotificationPayload {
  roomNumber: string;
  houseName: string;
  month: number;
  year: number;
  amount: string;
  dueDate: string;
}

export interface ContractNotificationPayload {
  contractCode: string;
  houseName: string;
  roomNumber: string;
  reason?: string | null;
}

export interface MaintenanceNotificationPayload {
  houseName: string;
  roomNumber: string;
  requestTitle: string;
  reason?: string | null;
}

export interface MoveOutNotificationPayload {
  houseName: string;
  roomNumber: string;
  scheduledDate?: string | null;
  reason?: string | null;
}

export interface SettlementNotificationPayload {
  houseName: string;
  roomNumber: string;
  amount: string;
}

export interface SubscriptionNotificationPayload {
  houseName: string;
  monthLabel: string;
  amount: string;
  dueDate: string;
}

export interface ListingNotificationPayload {
  listingTitle: string;
  reason?: string | null;
}

export interface AccountNotificationPayload {
  roleName?: string | null;
  reason?: string | null;
}

export interface NotificationPayloadMap {
  'rental_request.created': RentalRequestNotificationPayload;
  'rental_request.confirmed': RentalRequestNotificationPayload;
  'rental_request.rejected': RentalRequestNotificationPayload;
  'rental_request.canceled': RentalRequestNotificationPayload;
  'rental_request.expired': RentalRequestNotificationPayload;
  'deposit.created': DepositNotificationPayload;
  'deposit.refunded': DepositNotificationPayload;
  'deposit.forfeited': DepositNotificationPayload;
  'deposit.expired': DepositNotificationPayload;
  'payment.submitted': PaymentNotificationPayload;
  'payment.confirmed': PaymentNotificationPayload;
  'payment.rejected': PaymentNotificationPayload;
  'bill.issued': BillNotificationPayload;
  'bill.reminder': BillNotificationPayload;
  'bill.overdue': BillNotificationPayload;
  'bill.paid': BillNotificationPayload;
  'contract.pending_signature': ContractNotificationPayload;
  'contract.activated': ContractNotificationPayload;
  'contract.finished': ContractNotificationPayload;
  'contract.terminated': ContractNotificationPayload;
  'contract.liquidated': ContractNotificationPayload;
  'maintenance.created': MaintenanceNotificationPayload;
  'maintenance.assigned': MaintenanceNotificationPayload;
  'maintenance.processing': MaintenanceNotificationPayload;
  'maintenance.fixed': MaintenanceNotificationPayload;
  'maintenance.rejected': MaintenanceNotificationPayload;
  'maintenance.canceled': MaintenanceNotificationPayload;
  'move_out.created': MoveOutNotificationPayload;
  'move_out.approved': MoveOutNotificationPayload;
  'move_out.completed': MoveOutNotificationPayload;
  'move_out.rejected': MoveOutNotificationPayload;
  'move_out.canceled': MoveOutNotificationPayload;
  'settlement.created': SettlementNotificationPayload;
  'settlement.confirmed': SettlementNotificationPayload;
  'settlement.completed': SettlementNotificationPayload;
  'subscription.invoice_created': SubscriptionNotificationPayload;
  'subscription.payment_success': SubscriptionNotificationPayload;
  'subscription.warning': SubscriptionNotificationPayload;
  'subscription.locked': SubscriptionNotificationPayload;
  'subscription.paused': SubscriptionNotificationPayload;
  'listing.submitted': ListingNotificationPayload;
  'listing.approved': ListingNotificationPayload;
  'listing.rejected': ListingNotificationPayload;
  'listing.expired': ListingNotificationPayload;
  'listing.order_paid': ListingNotificationPayload;
  'listing.order_failed': ListingNotificationPayload;
  'account.kyc_approved': AccountNotificationPayload;
  'account.kyc_rejected': AccountNotificationPayload;
  'account.role_changed': AccountNotificationPayload;
}

export type NotificationEventKey = keyof NotificationPayloadMap;

export interface NotificationContent {
  type: NotificationType;
  title: string;
  message: string;
  channels: NotificationChannel[];
}

type TemplateBuilder<K extends NotificationEventKey> = (
  payload: NotificationPayloadMap[K],
) => NotificationContent;

const appointmentText = (payload: RentalRequestNotificationPayload): string =>
  formatVietnamDateTime(payload.appointmentDate);

const reasonSuffix = (reason: string | null | undefined): string => {
  const trimmed = reason?.trim();
  return trimmed !== undefined && trimmed !== ''
    ? ` Lý do: ${trimmed}`
    : '';
};

const pad = (value: number): string => String(value).padStart(2, '0');

const templates: { [K in NotificationEventKey]: TemplateBuilder<K> } = {
  'rental_request.created': (payload) => ({
    type: 'request',
    title: 'Có lịch xem phòng mới',
    message:
      `Khách đã đặt lịch xem phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `vào ${appointmentText(payload)}.`,
    channels: ['in_app', 'push'],
  }),

  'rental_request.confirmed': (payload) => ({
    type: 'request',
    title: 'Lịch xem phòng đã được xác nhận',
    message:
      `Chủ trọ đã xác nhận lịch xem phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `vào ${appointmentText(payload)}.`,
    channels: ['in_app', 'push', 'sms'],
  }),

  'rental_request.rejected': (payload) => ({
    type: 'request',
    title: 'Lịch xem phòng bị từ chối',
    message:
      `Lịch xem phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `vào ${appointmentText(payload)} đã bị từ chối.` +
      reasonSuffix(payload.rejectReason),
    channels: ['in_app', 'push', 'sms'],
  }),

  'rental_request.canceled': (payload) => ({
    type: 'request',
    title: 'Lịch xem phòng đã bị hủy',
    message:
      `Lịch xem phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `vào ${appointmentText(payload)} đã bị người thuê hủy.`,
    channels: ['in_app', 'push'],
  }),

  'rental_request.expired': (payload) => ({
    type: 'request',
    title: 'Lịch xem phòng đã hết hạn',
    message:
      `Yêu cầu xem phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `vào ${appointmentText(payload)} đã tự động hủy vì chủ trọ chưa xử lý trong 48 giờ. ` +
      'Bạn có thể đặt lại lịch mới.',
    channels: ['in_app', 'push'],
  }),

  'deposit.created': (payload) => ({
    type: 'deposit',
    title: 'Đã giữ chỗ phòng',
    message:
      `Phòng ${payload.roomNumber} tại ${payload.houseName} đã được giữ chỗ ` +
      `với tiền cọc ${formatVnd(payload.amount)}.`,
    channels: ['in_app', 'push'],
  }),

  'deposit.refunded': (payload) => ({
    type: 'deposit',
    title: 'Đã hoàn tiền cọc',
    message:
      `Đã hoàn ${formatVnd(payload.amount)} tiền cọc cho phòng ${payload.roomNumber} ` +
      `tại ${payload.houseName}.`,
    channels: ['in_app', 'push'],
  }),

  'deposit.forfeited': (payload) => ({
    type: 'deposit',
    title: 'Tiền cọc bị khấu trừ',
    message:
      `${formatVnd(payload.amount)} tiền cọc của phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `đã bị khấu trừ.` +
      reasonSuffix(payload.reason),
    channels: ['in_app', 'push'],
  }),

  'deposit.expired': (payload) => ({
    type: 'deposit',
    title: 'Yêu cầu giữ chỗ đã hết hạn',
    message:
      `Thời gian giữ chỗ phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đã hết hạn. Vui lòng đặt lại nếu bạn vẫn muốn thuê.',
    channels: ['in_app', 'push'],
  }),

  'payment.submitted': (payload) => ({
    type: 'payment',
    title: 'Đã ghi nhận thanh toán',
    message:
      `Đã ghi nhận thanh toán ${formatVnd(payload.amount)} cho phòng ${payload.roomNumber} ` +
      `tại ${payload.houseName} và đang chờ xác nhận.`,
    channels: ['in_app', 'push'],
  }),

  'payment.confirmed': (payload) => ({
    type: 'payment',
    title: 'Thanh toán đã được xác nhận',
    message:
      `Thanh toán ${formatVnd(payload.amount)} cho phòng ${payload.roomNumber} ` +
      `tại ${payload.houseName} đã được xác nhận.`,
    channels: ['in_app', 'push'],
  }),

  'payment.rejected': (payload) => ({
    type: 'payment',
    title: 'Thanh toán bị từ chối',
    message:
      `Thanh toán ${formatVnd(payload.amount)} cho phòng ${payload.roomNumber} ` +
      `tại ${payload.houseName} đã bị từ chối.` +
      reasonSuffix(payload.reason),
    channels: ['in_app', 'push', 'sms'],
  }),

  'bill.issued': (payload) => ({
    type: 'payment',
    title: `Hóa đơn tháng ${pad(payload.month)}/${payload.year}`,
    message:
      `Hóa đơn phòng ${payload.roomNumber} tại ${payload.houseName}: ` +
      `${formatVnd(payload.amount)}, hạn thanh toán ${payload.dueDate}.`,
    channels: ['in_app', 'push'],
  }),

  'bill.reminder': (payload) => ({
    type: 'payment',
    title: 'Nhắc thanh toán hóa đơn',
    message:
      `Hóa đơn tháng ${pad(payload.month)}/${payload.year} của phòng ${payload.roomNumber} ` +
      `tại ${payload.houseName} (${formatVnd(payload.amount)}) đến hạn ngày ${payload.dueDate}.`,
    channels: ['in_app', 'push', 'sms'],
  }),

  'bill.overdue': (payload) => ({
    type: 'payment',
    title: 'Hóa đơn đã quá hạn',
    message:
      `Hóa đơn tháng ${pad(payload.month)}/${payload.year} của phòng ${payload.roomNumber} ` +
      `tại ${payload.houseName} (${formatVnd(payload.amount)}) đã quá hạn từ ${payload.dueDate}.`,
    channels: ['in_app', 'push', 'sms'],
  }),

  'bill.paid': (payload) => ({
    type: 'payment',
    title: 'Hóa đơn đã được thanh toán',
    message:
      `Hóa đơn tháng ${pad(payload.month)}/${payload.year} của phòng ${payload.roomNumber} ` +
      `tại ${payload.houseName} (${formatVnd(payload.amount)}) đã được thanh toán đầy đủ.`,
    channels: ['in_app', 'push'],
  }),

  'contract.pending_signature': (payload) => ({
    type: 'contract',
    title: 'Hợp đồng chờ ký',
    message:
      `Hợp đồng ${payload.contractCode} cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đã được gửi và đang chờ ký.',
    channels: ['in_app', 'push'],
  }),

  'contract.activated': (payload) => ({
    type: 'contract',
    title: 'Hợp đồng đã có hiệu lực',
    message:
      `Hợp đồng ${payload.contractCode} cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đã có hiệu lực.',
    channels: ['in_app', 'push'],
  }),

  'contract.finished': (payload) => ({
    type: 'contract',
    title: 'Hợp đồng đã kết thúc',
    message:
      `Hợp đồng ${payload.contractCode} cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đã kết thúc.',
    channels: ['in_app', 'push'],
  }),

  'contract.terminated': (payload) => ({
    type: 'contract',
    title: 'Hợp đồng đã chấm dứt',
    message:
      `Hợp đồng ${payload.contractCode} cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đã chấm dứt.' +
      reasonSuffix(payload.reason),
    channels: ['in_app', 'push', 'sms'],
  }),

  'contract.liquidated': (payload) => ({
    type: 'contract',
    title: 'Hợp đồng đã thanh lý',
    message:
      `Hợp đồng ${payload.contractCode} cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đã được thanh lý.',
    channels: ['in_app', 'push'],
  }),

  'maintenance.created': (payload) => ({
    type: 'maintenance',
    title: 'Đã tiếp nhận yêu cầu sửa chữa',
    message:
      `Yêu cầu "${payload.requestTitle}" cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đã được tiếp nhận.',
    channels: ['in_app', 'push'],
  }),

  'maintenance.assigned': (payload) => ({
    type: 'maintenance',
    title: 'Yêu cầu sửa chữa đã được phân công',
    message:
      `Yêu cầu "${payload.requestTitle}" cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đã được phân công xử lý.',
    channels: ['in_app', 'push'],
  }),

  'maintenance.processing': (payload) => ({
    type: 'maintenance',
    title: 'Đang xử lý yêu cầu sửa chữa',
    message:
      `Yêu cầu "${payload.requestTitle}" cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đang được xử lý.',
    channels: ['in_app', 'push'],
  }),

  'maintenance.fixed': (payload) => ({
    type: 'maintenance',
    title: 'Yêu cầu sửa chữa đã hoàn tất',
    message:
      `Yêu cầu "${payload.requestTitle}" cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đã được khắc phục.',
    channels: ['in_app', 'push'],
  }),

  'maintenance.rejected': (payload) => ({
    type: 'maintenance',
    title: 'Yêu cầu sửa chữa bị từ chối',
    message:
      `Yêu cầu "${payload.requestTitle}" cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đã bị từ chối.' +
      reasonSuffix(payload.reason),
    channels: ['in_app', 'push'],
  }),

  'maintenance.canceled': (payload) => ({
    type: 'maintenance',
    title: 'Yêu cầu sửa chữa đã bị hủy',
    message:
      `Yêu cầu "${payload.requestTitle}" cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      'đã bị hủy.',
    channels: ['in_app', 'push'],
  }),

  'move_out.created': (payload) => ({
    type: 'contract',
    title: 'Đã tiếp nhận yêu cầu trả phòng',
    message:
      `Yêu cầu trả phòng ${payload.roomNumber} tại ${payload.houseName} đã được tiếp nhận.`,
    channels: ['in_app', 'push'],
  }),

  'move_out.approved': (payload) => ({
    type: 'contract',
    title: 'Yêu cầu trả phòng đã được duyệt',
    message:
      `Yêu cầu trả phòng ${payload.roomNumber} tại ${payload.houseName} đã được duyệt` +
      (payload.scheduledDate ? `, dự kiến ngày ${payload.scheduledDate}.` : '.'),
    channels: ['in_app', 'push'],
  }),

  'move_out.completed': (payload) => ({
    type: 'contract',
    title: 'Trả phòng đã hoàn tất',
    message:
      `Việc trả phòng ${payload.roomNumber} tại ${payload.houseName} đã hoàn tất.`,
    channels: ['in_app', 'push'],
  }),

  'move_out.rejected': (payload) => ({
    type: 'contract',
    title: 'Yêu cầu trả phòng bị từ chối',
    message:
      `Yêu cầu trả phòng ${payload.roomNumber} tại ${payload.houseName} đã bị từ chối.` +
      reasonSuffix(payload.reason),
    channels: ['in_app', 'push'],
  }),

  'move_out.canceled': (payload) => ({
    type: 'contract',
    title: 'Yêu cầu trả phòng đã bị hủy',
    message:
      `Yêu cầu trả phòng ${payload.roomNumber} tại ${payload.houseName} đã bị hủy.`,
    channels: ['in_app', 'push'],
  }),

  'settlement.created': (payload) => ({
    type: 'payment',
    title: 'Đã lập quyết toán hợp đồng',
    message:
      `Bản quyết toán cho phòng ${payload.roomNumber} tại ${payload.houseName} đã được lập, ` +
      `số tiền quyết toán ${formatVnd(payload.amount)}.`,
    channels: ['in_app', 'push'],
  }),

  'settlement.confirmed': (payload) => ({
    type: 'payment',
    title: 'Quyết toán đã được xác nhận',
    message:
      `Bản quyết toán cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `(${formatVnd(payload.amount)}) đã được xác nhận.`,
    channels: ['in_app', 'push'],
  }),

  'settlement.completed': (payload) => ({
    type: 'payment',
    title: 'Quyết toán đã hoàn tất',
    message:
      `Bản quyết toán cho phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `(${formatVnd(payload.amount)}) đã hoàn tất.`,
    channels: ['in_app', 'push'],
  }),

  'subscription.invoice_created': (payload) => ({
    type: 'payment',
    title: `Hóa đơn phí quản lý tháng ${payload.monthLabel}`,
    message:
      `Hóa đơn phí quản lý tháng ${payload.monthLabel} của ${payload.houseName}: ` +
      `${formatVnd(payload.amount)}, hạn thanh toán ${payload.dueDate}.`,
    channels: ['in_app', 'push'],
  }),

  'subscription.payment_success': (payload) => ({
    type: 'payment',
    title: 'Đã thanh toán phí quản lý',
    message:
      `Đã ghi nhận thanh toán ${formatVnd(payload.amount)} cho hóa đơn tháng ${payload.monthLabel} ` +
      `của ${payload.houseName}.`,
    channels: ['in_app', 'push'],
  }),

  'subscription.warning': (payload) => ({
    type: 'payment',
    title: 'Phí quản lý sắp đến hạn thanh toán',
    message:
      `Hóa đơn phí quản lý tháng ${payload.monthLabel} (${formatVnd(payload.amount)}) của ` +
      `${payload.houseName} sẽ đến hạn ngày ${payload.dueDate}.`,
    channels: ['in_app', 'push'],
  }),

  'subscription.locked': (payload) => ({
    type: 'payment',
    title: 'Phí quản lý quá hạn - tạm khóa nhà',
    message:
      `Hóa đơn phí quản lý tháng ${payload.monthLabel} (${formatVnd(payload.amount)}) của ` +
      `${payload.houseName} đã quá hạn ngày ${payload.dueDate}.`,
    channels: ['in_app', 'push'],
  }),

  'subscription.paused': (payload) => ({
    type: 'payment',
    title: 'Tạm dừng phí quản lý',
    message: `${payload.houseName} hiện không còn phòng quản lý nên phí quản lý đã tạm dừng.`,
    channels: ['in_app', 'push'],
  }),

  'listing.submitted': (payload) => ({
    type: 'system',
    title: 'Tin đăng đã được gửi duyệt',
    message: `Tin "${payload.listingTitle}" đã được gửi và đang chờ duyệt.`,
    channels: ['in_app', 'push'],
  }),

  'listing.approved': (payload) => ({
    type: 'system',
    title: 'Tin đăng đã được duyệt',
    message: `Tin "${payload.listingTitle}" đã được duyệt và đang hiển thị công khai.`,
    channels: ['in_app', 'push'],
  }),

  'listing.rejected': (payload) => ({
    type: 'system',
    title: 'Tin đăng bị từ chối',
    message: `Tin "${payload.listingTitle}" đã bị từ chối.` + reasonSuffix(payload.reason),
    channels: ['in_app', 'push'],
  }),

  'listing.expired': (payload) => ({
    type: 'system',
    title: 'Tin đăng đã hết hạn',
    message: `Tin "${payload.listingTitle}" đã hết hạn. Gia hạn để tiếp tục hiển thị.`,
    channels: ['in_app', 'push'],
  }),

  'listing.order_paid': (payload) => ({
    type: 'payment',
    title: 'Thanh toán tin đăng thành công',
    message: `Đã ghi nhận thanh toán cho tin "${payload.listingTitle}".`,
    channels: ['in_app', 'push'],
  }),

  'listing.order_failed': (payload) => ({
    type: 'payment',
    title: 'Thanh toán tin đăng thất bại',
    message:
      `Thanh toán cho tin "${payload.listingTitle}" không thành công.` +
      reasonSuffix(payload.reason),
    channels: ['in_app', 'push'],
  }),

  'account.kyc_approved': () => ({
    type: 'system',
    title: 'Hồ sơ chủ trọ đã được duyệt',
    message: 'Hồ sơ xác minh chủ trọ của bạn đã được phê duyệt.',
    channels: ['in_app', 'push'],
  }),

  'account.kyc_rejected': (payload) => ({
    type: 'system',
    title: 'Hồ sơ chủ trọ bị từ chối',
    message: 'Hồ sơ xác minh chủ trọ của bạn bị từ chối.' + reasonSuffix(payload.reason),
    channels: ['in_app', 'push', 'sms'],
  }),

  'account.role_changed': (payload) => ({
    type: 'system',
    title: 'Vai trò tài khoản đã thay đổi',
    message:
      'Vai trò tài khoản của bạn đã được cập nhật' +
      (payload.roleName ? ` thành ${payload.roleName}` : '') +
      '.',
    channels: ['in_app', 'push'],
  }),
};

export const buildNotificationContent = <K extends NotificationEventKey>(
  eventKey: K,
  payload: NotificationPayloadMap[K],
): NotificationContent =>
  (templates[eventKey] as TemplateBuilder<K>)(payload);
