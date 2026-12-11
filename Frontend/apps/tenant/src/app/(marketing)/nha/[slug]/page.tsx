import type { Metadata } from "next";
import { Suspense } from "react";
import { DetailSkeleton } from "@/components/property/detail/detail-skeleton";
import { HouseDetail } from "@/components/property/detail/house-detail";
import { getHouseDetail } from "@/lib/property-data";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

function truncate(text: string, max: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();

  return normalized.length > max
    ? `${normalized.slice(0, max - 1).trimEnd()}…`
    : normalized;
}

function absoluteUrl(url: string): string {
  if (/^https?:\/\//.test(url)) {
    return url;
  }

  return `${SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function generateMetadata({
  params,
}: PageProps<"/nha/[slug]">): Promise<Metadata> {
  const { slug } = await params;

  if (slug.trim() === "") {
    return { title: "Không tìm thấy toà nhà | NhàTrọ" };
  }

  const result = await getHouseDetail(slug);

  if (result.status !== "ok") {
    return { title: "Không tìm thấy toà nhà | NhàTrọ" };
  }

  const { house, images, rooms } = result.data;
  const area = [house.location.districtName, house.location.provinceName]
    .filter((part): part is string => part !== null && part !== "")
    .join(", ");
  const availableCount = rooms.filter(
    (room) => room.status === "available",
  ).length;
  const title = `${house.name}${area === "" ? "" : ` — ${area}`} | NhàTrọ`;
  const description = truncate(
    house.description ??
      `Toà nhà ${house.name} tại ${area}. ${rooms.length} phòng, ${availableCount} phòng còn trống. Xem giá thuê, tiện ích và đặt lịch xem.`,
    160,
  );
  const canonical = `${SITE_URL}/nha/${house.slug}`;
  const image = images.find((item) => item.url !== null)?.url ?? null;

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
      ...(image !== null
        ? { images: [{ url: absoluteUrl(image), alt: house.name }] }
        : {}),
    },
    twitter: {
      card: image !== null ? "summary_large_image" : "summary",
      title,
      description,
      ...(image !== null ? { images: [absoluteUrl(image)] } : {}),
    },
  };
}

export default function HouseDetailPage({ params }: PageProps<"/nha/[slug]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <HouseDetailContent params={params} />
    </Suspense>
  );
}

async function HouseDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return <HouseDetail slug={slug} />;
}
