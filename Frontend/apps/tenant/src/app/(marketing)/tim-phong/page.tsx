import type { Metadata } from "next";
import { SearchScreen } from "@/components/search/search-screen";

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
      ? "Tìm nhà trọ, phòng còn trống | NhàTrọ"
      : `Tìm nhà trọ "${query.slice(0, 60)}" | NhàTrọ`;
  const description =
    query === ""
      ? "Duyệt danh sách nhà trọ và phòng còn trống của chủ nhà. Lọc theo khu vực, giá và tiện ích để chọn nơi ở ưng ý."
      : `Nhà trọ còn phòng phù hợp với "${query.slice(0, 80)}": lọc theo giá, khu vực và tiện ích để chọn nơi ở.`;

  const canonical = `${SITE_URL}/tim-phong`;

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
  return <SearchScreen searchParams={searchParams} />;
}
