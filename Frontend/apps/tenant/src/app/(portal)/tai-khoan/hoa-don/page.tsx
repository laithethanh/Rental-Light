import type { Metadata } from "next";
import { BillsPage } from "@/components/portal/billing/bills-page";

export const metadata: Metadata = {
  title: "Hóa đơn | NhàTrọ",
  description:
    "Danh sách hóa đơn tiền phòng, dịch vụ và tình trạng thanh toán của bạn.",
};

export default function BillsRoutePage() {
  return <BillsPage />;
}
