import type { Metadata } from "next";
import { MoveOutPage } from "@/components/portal/move-out/move-out-page";

export const metadata: Metadata = {
  title: "Trả phòng | Rental Light",
  description:
    "Gửi yêu cầu trả phòng, theo dõi trạng thái và xem quyết toán sau khi bàn giao.",
};

export default async function MoveOutRoutePage({
  searchParams,
}: PageProps<"/tai-khoan/tra-phong">) {
  const { contractId } = await searchParams;
  const raw = Array.isArray(contractId) ? contractId[0] : contractId;
  const parsed = raw !== undefined ? Number(raw) : Number.NaN;
  const initialContractId =
    Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;

  return <MoveOutPage initialContractId={initialContractId} />;
}
