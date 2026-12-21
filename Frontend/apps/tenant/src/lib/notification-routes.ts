import type { NotificationItem } from "@repo/types";

type NotificationRef = Pick<
  NotificationItem,
  "relatedType" | "relatedId" | "type"
>;

function routeFor(key: string, id: number | null): string | null {
  switch (key) {
    case "bill":
      return id === null ? "/tai-khoan/hoa-don" : `/tai-khoan/hoa-don/${id}`;
    case "payment":
      return id === null
        ? "/tai-khoan/thanh-toan"
        : `/tai-khoan/thanh-toan/${id}`;
    case "contract":
      return id === null
        ? "/tai-khoan/hop-dong"
        : `/tai-khoan/hop-dong/${id}`;
    case "deposit":
      return "/tai-khoan/coc";
    case "request":
    case "rental_request":
    case "rentalrequest":
      return "/tai-khoan/yeu-cau-thue";
    case "maintenance":
    case "maintenance_request":
    case "maintenancerequest":
      return id === null ? "/tai-khoan/su-co" : `/tai-khoan/su-co/${id}`;
    case "move_out":
    case "move_out_request":
    case "moveoutrequest":
      return "/tai-khoan/tra-phong";
    case "contact_verification":
      return "/tai-khoan/cai-dat#ho-so";
    case "security":
    case "security_alert":
    case "session":
      return "/tai-khoan/cai-dat#bao-mat";
    default:
      return null;
  }
}

/**
 * Resolve the deep-link for a notification. Returns `null` when the
 * notification has no destination — the caller should only mark it as read.
 */
export function notificationHref(notification: NotificationRef): string | null {
  const relatedType = notification.relatedType?.toLowerCase() ?? "";
  const fallbackType = notification.type?.toLowerCase() ?? "";
  const id = notification.relatedId;

  return routeFor(relatedType, id) ?? routeFor(fallbackType, id);
}
