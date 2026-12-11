import type { NotificationItem } from "@repo/types";

type NotificationRef = Pick<NotificationItem, "relatedType" | "relatedId">;

export function notificationHref(notification: NotificationRef): string {
  const type = notification.relatedType?.toLowerCase() ?? "";
  const id = notification.relatedId;

  if (type === "bill" && id !== null) {
    return `/tai-khoan/hoa-don/${id}`;
  }

  if (type === "payment") {
    return "/tai-khoan/hoa-don";
  }

  if (type === "contract") {
    return "/tai-khoan/hop-dong";
  }

  if (type === "deposit") {
    return "/tai-khoan/coc";
  }

  if (type === "request" || type === "rental_request" || type === "rentalrequest") {
    return "/tai-khoan/yeu-cau-thue";
  }

  if (type === "maintenance") {
    return "/tai-khoan/su-co";
  }

  return "/tai-khoan/thong-bao";
}
