import type { Metadata } from "next";
import { PaymentsPage } from "@/components/portal/billing/payments-page";

export const metadata: Metadata = {
  title: "Lịch sử thanh toán | NhàTrọ",
  description:
    "Theo dõi các giao dịch thanh toán hóa đơn và tiền cọc của bạn.",
};

export default function PaymentsRoutePage() {
  return <PaymentsPage />;
}
