import type { Metadata } from "next";
import { CreateListingScreen } from "@/components/marketplace/create-listing-screen";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  title: "Đăng tin cho thuê · Rental Light",
  description:
    "Đăng tin phòng trọ, ở ghép, nhà nguyên căn, căn hộ. Chọn gói tin thường hoặc VIP và thanh toán qua VNPay.",
  alternates: { canonical: `${SITE_URL}/dang-tin` },
  robots: { index: false, follow: false, noarchive: true, nosnippet: true, noimageindex: true },
};

type PageProps = {
  searchParams: Promise<{
    listingId?: string | string[];
    step?: string | string[];
  }>;
};

const readListingId = (
  value: string | string[] | undefined,
): number | undefined => {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number(raw);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

const readStep = (value: string | string[] | undefined): 1 | 2 => {
  const raw = Array.isArray(value) ? value[0] : value;

  return raw === "package" ? 2 : 1;
};

export default async function CreateListingPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const listingId = readListingId(params.listingId);
  const initialStep = listingId === undefined ? 1 : readStep(params.step);

  return (
    <CreateListingScreen
      key={`${listingId ?? "new"}-${initialStep}`}
      initialListingId={listingId}
      initialStep={initialStep}
    />
  );
}
