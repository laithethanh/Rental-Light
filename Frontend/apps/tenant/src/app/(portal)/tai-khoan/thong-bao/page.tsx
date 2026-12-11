import type { Metadata } from "next";
import { NotificationsPage } from "@/components/portal/account/notifications-page";

export const metadata: Metadata = {
  title: "Thông báo | NhàTrọ",
  description:
    "Cập nhật về hóa đơn, hợp đồng, tiền cọc và yêu cầu của bạn.",
};

export default function NotificationsRoutePage() {
  return <NotificationsPage />;
}
