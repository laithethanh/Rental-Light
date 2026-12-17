import type { Metadata } from "next";
import { ContractDetailPage } from "@/components/portal/contract/contract-detail-page";

export const metadata: Metadata = {
  title: "Chi tiết hợp đồng | Rental Light",
  description:
    "Thông tin hợp đồng thuê, người ở, lịch sử giá và biên bản bàn giao.",
};

export default async function ContractDetailRoutePage({
  params,
}: PageProps<"/tai-khoan/hop-dong/[id]">) {
  const { id } = await params;

  return <ContractDetailPage contractId={Number(id)} />;
}
