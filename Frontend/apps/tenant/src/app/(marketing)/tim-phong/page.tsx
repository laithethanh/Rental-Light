import type { Metadata } from "next";
import { ListingSearchScreen } from "@/components/marketplace/listing-search-screen";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

type SearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const params = await searchParams;
  const rawQuery = params.q;
  const query = (Array.isArray(rawQuery) ? rawQuery[0] : rawQuery) ?? "";

  const title =
    query === ""
      ? "Tìm phòng trọ, căn hộ cho thuê | NhàTrọ"
      : `Tìm phòng trọ "${query.slice(0, 60)}" | NhàTrọ`;
  const description =
    query === ""
      ? "Duyệt tin cho thuê phòng trọ, ở ghép, nhà nguyên căn và căn hộ dịch vụ. Lọc theo khu vực, giá và loại hình."
      : `Tin cho thuê phù hợp với "${query.slice(0, 80)}": lọc theo giá, khu vực và loại hình để chọn nơi ở ưng ý.`;

  const canonical = `${SITE_URL}/tin-dang`;

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: false, follow: true },
    openGraph: {
      title,
      description,
      type: "website",
      locale: "vi_VN",
      siteName: "NhàTrọ",
      url: canonical,
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export default function SearchPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return <ListingSearchScreen searchParams={searchParams} />;
}
