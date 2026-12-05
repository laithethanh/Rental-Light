import type { NotificationChannel, NotificationType } from '../models';
import { formatVietnamDateTime } from '../utils/dateTime';

export interface RentalRequestNotificationPayload {
  roomNumber: string;
  houseName: string;
  appointmentDate: Date;
  rejectReason?: string | null;
}

export type NotificationEventKey =
  | 'rental_request.created'
  | 'rental_request.confirmed'
  | 'rental_request.rejected'
  | 'rental_request.canceled'
  | 'rental_request.expired';

export interface NotificationContent {
  type: NotificationType;
  title: string;
  message: string;
  channels: NotificationChannel[];
}

type TemplateBuilder = (payload: RentalRequestNotificationPayload) => NotificationContent;

const appointmentText = (payload: RentalRequestNotificationPayload): string =>
  formatVietnamDateTime(payload.appointmentDate);

const templates: Record<NotificationEventKey, TemplateBuilder> = {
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

  'rental_request.rejected': (payload) => {
    const reason = payload.rejectReason?.trim();

    return {
      type: 'request',
      title: 'Lịch xem phòng bị từ chối',
      message:
        `Lịch xem phòng ${payload.roomNumber} tại ${payload.houseName} ` +
        `vào ${appointmentText(payload)} đã bị từ chối.` +
        (reason !== undefined && reason !== '' ? ` Lý do: ${reason}` : ''),
      channels: ['in_app', 'push', 'sms'],
    };
  },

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
};

export const buildNotificationContent = (
  eventKey: NotificationEventKey,
  payload: RentalRequestNotificationPayload,
): NotificationContent => templates[eventKey](payload);
