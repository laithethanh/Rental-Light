import type { Metadata } from "next";
import { PaymentResultScreen } from "@/components/marketplace/payment-result-screen";

export const metadata: Metadata = {
  title: "Kết quả thanh toán · Rental Light",
  description: "Xác minh kết quả thanh toán gói đăng tin qua VNPay.",
  robots: { index: false, follow: false },
};

const flattenVnpayQuery = (
  params: Record<string, string | string[] | undefined>,
): Record<string, string> => {
  const query: Record<string, string> = {};

  for (const [key, value] of Object.entries(params)) {
    if (!key.startsWith("vnp_")) continue;

    const single = Array.isArray(value) ? value[0] : value;

    if (typeof single === "string" && single !== "") {
      query[key] = single;
    }
  }

  return query;
};

export default async function PaymentResultPage({
  searchParams,
}: PageProps<"/thanh-toan/ket-qua">) {
  const params = await searchParams;

  return (
    <PaymentResultScreen
      vnpayQuery={flattenVnpayQuery(
        params as Record<string, string | string[] | undefined>,
      )}
    />
  );
}
