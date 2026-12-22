import type { NotificationChannel, NotificationType } from '../models';
import { formatVietnamDateTime } from '../utils/dateTime';

export interface RentalRequestNotificationPayload {
  roomNumber: string;
  houseName: string;
  appointmentDate: Date;
  rejectReason?: string | null;
}

export interface NotificationPayloadMap {
  'rental_request.created': RentalRequestNotificationPayload;
  'rental_request.confirmed': RentalRequestNotificationPayload;
  'rental_request.rejected': RentalRequestNotificationPayload;
  'rental_request.canceled': RentalRequestNotificationPayload;
  'rental_request.expired': RentalRequestNotificationPayload;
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

const templates: { [K in NotificationEventKey]: TemplateBuilder<K> } = {
  'rental_request.created': (payload) => ({
    type: 'request',
    title: 'Có lịch xem phòng mới',
    message:
      `Khách đã đặt lịch xem phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `vào ${appointmentText(payload)}.`,
    channels: ['in_app'],
  }),

  'rental_request.confirmed': (payload) => ({
    type: 'request',
    title: 'Lịch xem phòng đã được xác nhận',
    message:
      `Chủ trọ đã xác nhận lịch xem phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `vào ${appointmentText(payload)}.`,
    channels: ['in_app', 'sms'],
  }),

  'rental_request.rejected': (payload) => ({
    type: 'request',
    title: 'Lịch xem phòng bị từ chối',
    message:
      `Lịch xem phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `vào ${appointmentText(payload)} đã bị từ chối.` +
      reasonSuffix(payload.rejectReason),
    channels: ['in_app', 'sms'],
  }),

  'rental_request.canceled': (payload) => ({
    type: 'request',
    title: 'Lịch xem phòng đã bị hủy',
    message:
      `Lịch xem phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `vào ${appointmentText(payload)} đã bị người thuê hủy.`,
    channels: ['in_app'],
  }),

  'rental_request.expired': (payload) => ({
    type: 'request',
    title: 'Lịch xem phòng đã hết hạn',
    message:
      `Yêu cầu xem phòng ${payload.roomNumber} tại ${payload.houseName} ` +
      `vào ${appointmentText(payload)} đã tự động hủy vì chủ trọ chưa xử lý trong 48 giờ. ` +
      'Bạn có thể đặt lại lịch mới.',
    channels: ['in_app'],
  }),
};

export const buildNotificationContent = <K extends NotificationEventKey>(
  eventKey: K,
  payload: NotificationPayloadMap[K],
): NotificationContent =>
  (templates[eventKey] as TemplateBuilder<K>)(payload);
