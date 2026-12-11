import type { Metadata } from "next";
import { Suspense } from "react";
import { DetailSkeleton } from "@/components/property/detail/detail-skeleton";
import { RoomDetail } from "@/components/property/detail/room-detail";
import { formatMoney } from "@/lib/format";
import { getRoomDetail } from "@/lib/property-data";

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
}: PageProps<"/phong/[id]">): Promise<Metadata> {
  const { id } = await params;
  const roomId = Number(id);

  if (!Number.isInteger(roomId) || roomId <= 0) {
    return { title: "Không tìm thấy phòng | NhàTrọ" };
  }

  const result = await getRoomDetail(roomId);

  if (result.status !== "ok") {
    return { title: "Không tìm thấy phòng | NhàTrọ" };
  }

  const { room, house, images, locked } = result.data;
  const area = [house.location.wardName, house.location.districtName]
    .filter((part): part is string => part !== null && part !== "")
    .join(", ");
  const title = `Phòng ${room.roomNumber} tại ${house.name} — ${formatMoney(
    room.priceRoom,
    { unit: "tháng" },
  )} | NhàTrọ`;
  const description = truncate(
    room.description ??
      `Phòng ${room.roomNumber} tại ${house.name}${area === "" ? "" : `, ${area}`}. Diện tích ${room.area} m², tối đa ${room.maxPeople} người.`,
    160,
  );
  const canonical = `${SITE_URL}/phong/${room.id}`;
  const image = images.find((item) => item.url !== null)?.url ?? null;

  return {
    title,
    description,
    alternates: { canonical },
    robots: locked ? { index: true, follow: true } : undefined,
    openGraph: {
      title,
      description,
      type: "website",
      locale: "vi_VN",
      siteName: "NhàTrọ",
      url: canonical,
      ...(image !== null
        ? { images: [{ url: absoluteUrl(image), alt: title }] }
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

export default function RoomDetailPage({ params }: PageProps<"/phong/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <RoomDetailContent params={params} />
    </Suspense>
  );
}

async function RoomDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <RoomDetail id={Number(id)} />;
}
