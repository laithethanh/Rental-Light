import type { Metadata } from "next";
import { ListingSearchScreen } from "@/components/marketplace/listing-search-screen";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const metadata: Metadata = {
    title: "Tin cho thuê phòng trọ, căn hộ, nhà nguyên căn · Rental Light",
  description:
    "Tìm tin cho thuê phòng trọ, ở ghép, nhà nguyên căn, căn hộ chung cư và căn hộ dịch vụ. Lọc theo khu vực, giá và loại hình.",
  alternates: { canonical: `${SITE_URL}/tin-dang` },
  openGraph: {
  title: "Tin cho thuê phòng trọ, căn hộ, nhà nguyên căn · Rental Light",
    description:
      "Chợ tin cho thuê với đầy đủ loại hình, giá và khu vực. Liên hệ trực tiếp người đăng.",
    type: "website",
    locale: "vi_VN",
    siteName: "Rental Light",
    url: `${SITE_URL}/tin-dang`,
  },
};

export default function ListingSearchPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return <ListingSearchScreen searchParams={searchParams} />;
}
