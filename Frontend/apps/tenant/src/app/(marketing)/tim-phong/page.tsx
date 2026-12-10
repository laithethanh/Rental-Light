import type { Metadata } from "next";
import { Suspense } from "react";
import {
  SearchScreen,
  SearchScreenSkeleton,
} from "@/components/search/search-screen";
import { buildSearchPath, parseSearchFilters } from "@/lib/search-filters";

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
  const filters = parseSearchFilters(params);
  const query = filters.q;

  const title =
    query === ""
      ? "Tìm phòng trọ, căn hộ cho thuê | NhàTrọ"
      : `Tìm phòng trọ “${query.slice(0, 60)}” | NhàTrọ`;
  const description =
    query === ""
      ? "Duyệt nhà cho thuê và lọc theo khu vực, giá, diện tích, tiện ích. Cập nhật liên tục, đặt lịch xem nhanh."
      : `Nhà cho thuê phù hợp với “${query.slice(0, 80)}”: lọc theo giá, diện tích và tiện ích để chọn nơi ở ưng ý.`;
  const canonical = `${SITE_URL}${buildSearchPath(filters)}`;

  return {
    title,
    description,
    alternates: { canonical },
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
  return (
    <Suspense fallback={<SearchScreenSkeleton />}>
      <SearchScreen searchParams={searchParams} />
    </Suspense>
  );
}
