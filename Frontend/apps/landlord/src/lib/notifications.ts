import type { NotificationItem, NotificationType } from "@repo/types";
import {
  Bell,
  CreditCard,
  FileSignature,
  HandCoins,
  Inbox,
  ReceiptText,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export interface NotificationTypeMeta {
  label: string;
  icon: LucideIcon;
  accent: string;
}

export const NOTIFICATION_TYPE_META: Record<
  NotificationType,
  NotificationTypeMeta
> = {
  bill: {
    label: "Hóa đơn",
    icon: ReceiptText,
    accent: "bg-status-yellow-bg text-status-yellow-fg",
  },
  payment: {
    label: "Thanh toán",
    icon: CreditCard,
    accent: "bg-status-green-bg text-status-green-fg",
  },
  contract: {
    label: "Hợp đồng",
    icon: FileSignature,
    accent: "bg-status-indigo-bg text-status-indigo-fg",
  },
  deposit: {
    label: "Tiền cọc",
    icon: HandCoins,
    accent: "bg-status-indigo-bg text-status-indigo-fg",
  },
  request: {
    label: "Yêu cầu thuê",
    icon: Inbox,
    accent: "bg-status-indigo-bg text-status-indigo-fg",
  },
  maintenance: {
    label: "Sự cố",
    icon: Wrench,
    accent: "bg-status-yellow-bg text-status-yellow-fg",
  },
  payout: {
    label: "Chi trả",
    icon: Wallet,
    accent: "bg-status-green-bg text-status-green-fg",
  },
  system: {
    label: "Hệ thống",
    icon: Bell,
    accent: "bg-status-gray-bg text-status-gray-fg",
  },
};

const SECTION_BY_RELATED_TYPE: Readonly<Record<string, string>> = {
  rental_request: "requests",
  request: "requests",
  payment: "payments",
  bill: "bills",
  contract: "contracts",
  deposit: "deposits",
  maintenance_request: "maintenance",
  maintenance: "maintenance",
  move_out_request: "move-outs",
  settlement: "settlements",
};

const SECTION_BY_TYPE: Partial<Record<NotificationType, string>> = {
  bill: "bills",
  payment: "payments",
  contract: "contracts",
  deposit: "deposits",
  request: "requests",
  maintenance: "maintenance",
};

export const resolveNotificationHref = (
  item: NotificationItem,
  selectedHouseId: number | null,
): string => {
  if (item.relatedType === "contact_verification") {
    return "/profile";
  }

  if (item.relatedType === "house" && item.relatedId !== null) {
    return `/houses/${item.relatedId}`;
  }

  const section =
    item.relatedType === null
      ? SECTION_BY_TYPE[item.type]
      : SECTION_BY_RELATED_TYPE[item.relatedType];

  if (section === undefined) {
    return "/notifications";
  }

  if (selectedHouseId === null) {
    return "/houses";
  }

  return `/houses/${selectedHouseId}/${section}`;
};

export const notificationTypeLabel = (type: NotificationType): string =>
  NOTIFICATION_TYPE_META[type].label;
