import type { Metadata } from "next";
import { ContractsPage } from "@/components/portal/contract/contracts-page";

export const metadata: Metadata = {
  title: "Hợp đồng của tôi | Rental Light",
  description:
    "Xem điều khoản hợp đồng thuê, người ở, lịch sử điều chỉnh giá và biên bản bàn giao.",
};

export default function ContractsRoutePage() {
  return <ContractsPage />;
}
