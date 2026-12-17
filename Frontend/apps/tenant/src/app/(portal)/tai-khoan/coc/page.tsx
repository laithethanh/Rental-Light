import type { Metadata } from "next";
import { DepositsPage } from "@/components/portal/lease/deposits-page";

export const metadata: Metadata = {
  title: "Tiền cọc | Rental Light",
  description:
    "Quản lý khoản cọc giữ phòng, trạng thái thanh toán và hoàn cọc của bạn.",
};

export default function DepositsRoutePage() {
  return <DepositsPage />;
}
