import {
  Bell,
  CreditCard,
  FileText,
  HandCoins,
  Megaphone,
  ReceiptText,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { NOTIFICATION_TYPES, type NotificationType } from "@repo/types";

interface NotificationTypeMeta {
  label: string;
  icon: LucideIcon;
  chip: string;
  tag: string;
}

export const NOTIFICATION_TYPE_META: Record<NotificationType, NotificationTypeMeta> =
  {
    bill: {
      label: "Hóa đơn",
      icon: ReceiptText,
      chip: "bg-status-yellow-bg text-status-yellow-fg",
      tag: "bg-status-yellow-bg text-status-yellow-fg",
    },
    payment: {
      label: "Thanh toán",
      icon: CreditCard,
      chip: "bg-status-green-bg text-status-green-fg",
      tag: "bg-status-green-bg text-status-green-fg",
    },
    contract: {
      label: "Hợp đồng",
      icon: FileText,
      chip: "bg-status-indigo-bg text-status-indigo-fg",
      tag: "bg-status-indigo-bg text-status-indigo-fg",
    },
    deposit: {
      label: "Tiền cọc",
      icon: HandCoins,
      chip: "bg-status-yellow-bg text-status-yellow-fg",
      tag: "bg-status-yellow-bg text-status-yellow-fg",
    },
    request: {
      label: "Yêu cầu thuê",
      icon: Megaphone,
      chip: "bg-status-indigo-bg text-status-indigo-fg",
      tag: "bg-status-indigo-bg text-status-indigo-fg",
    },
    maintenance: {
      label: "Sự cố",
      icon: Wrench,
      chip: "bg-status-red-bg text-status-red-fg",
      tag: "bg-status-red-bg text-status-red-fg",
    },
    payout: {
      label: "Chi trả",
      icon: HandCoins,
      chip: "bg-status-green-bg text-status-green-fg",
      tag: "bg-status-green-bg text-status-green-fg",
    },
    system: {
      label: "Hệ thống",
      icon: Bell,
      chip: "bg-status-gray-bg text-status-gray-fg",
      tag: "bg-status-gray-bg text-status-gray-fg",
    },
  };

export const NOTIFICATION_TYPE_OPTIONS: { value: NotificationType; label: string }[] =
  NOTIFICATION_TYPES.map((type) => ({
    value: type,
    label: NOTIFICATION_TYPE_META[type].label,
  }));

export function getNotificationTypeMeta(type: string): NotificationTypeMeta {
  return (
    NOTIFICATION_TYPE_META[type as NotificationType] ?? NOTIFICATION_TYPE_META.system
  );
}
