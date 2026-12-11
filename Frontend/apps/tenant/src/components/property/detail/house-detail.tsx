import type { ReactNode } from "react";
import type { RoomSummary } from "@repo/types";
import Decimal from "decimal.js";
import {
  Building2,
  Car,
  ClipboardList,
  Clock,
  ExternalLink,
  MapPin,
} from "lucide-react";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { Container } from "@/components/layout/container";
import { EmptyState } from "@/components/data/empty-state";
import { RoomCard } from "@/components/property/room-card";
import { DetailError } from "@/components/property/detail/detail-error";
import { GalleryMosaic } from "@/components/property/detail/gallery-mosaic";
import { JsonLd } from "@/components/property/detail/json-ld";
import { LandlordContactCard } from "@/components/property/detail/landlord-contact-card";
import { LockedLocationCard } from "@/components/property/detail/locked-location-card";
import { LocationMapLazy } from "@/components/property/detail/location-map-lazy";
import { PaymentChips } from "@/components/property/detail/payment-chips";
import { ServiceList } from "@/components/property/detail/service-list";
import { ShareButton } from "@/components/property/detail/share-button";
import { formatMoney } from "@/lib/format";
import { getHouseDetail } from "@/lib/property-data";
import { cn } from "@/lib/utils";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

function absoluteUrl(url: string): string {
  if (/^https?:\/\//.test(url)) {
    return url;
  }

  return `${SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function lowestPrice(rooms: RoomSummary[]): string | null {
  if (rooms.length === 0) {
    return null;
  }

  const min = rooms.reduce((value, room) => {
    const price = new Decimal(room.priceRoom);

    return price.lt(value) ? price : value;
  }, new Decimal(rooms[0].priceRoom));

  return min.toFixed(2);
}

function sortRooms(rooms: RoomSummary[]): RoomSummary[] {
  return [...rooms].sort((a, b) => {
    const rank = (status: string) => (status === "available" ? 0 : 1);
    const byStatus = rank(a.status) - rank(b.status);

    if (byStatus !== 0) {
      return byStatus;
    }

    return new Decimal(a.priceRoom).comparedTo(new Decimal(b.priceRoom));
  });
}

export async function HouseDetail({ slug }: { slug: string }) {
  if (slug.trim() === "") {
    notFound();
  }

  const result = await getHouseDetail(slug);

  if (result.status === "not-found") {
    notFound();
  }

  if (result.status === "error") {
    return <DetailError title="Không tải được thông tin toà nhà" />;
  }

  const { house, images, rooms, services, locked } = result.data;
  const area = [
    house.location.wardName,
    house.location.districtName,
    house.location.provinceName,
  ]
    .filter((part): part is string => part !== null && part !== "")
    .join(", ");

  const latitude =
    house.location.latitude === null ? null : Number(house.location.latitude);
  const longitude =
    house.location.longitude === null ? null : Number(house.location.longitude);
  const coords =
    latitude !== null &&
    longitude !== null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude)
      ? { latitude, longitude }
      : null;

  const availableCount = rooms.filter((room) => room.status === "available").length;
  const minPrice = lowestPrice(rooms);
  const galleryImages = images.map((image) => ({
    id: image.id,
    url: image.url,
  }));
  const sortedRooms = sortRooms(rooms);
  const viewRoom =
    sortedRooms.find((room) => room.status === "available") ?? sortedRooms[0];
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    house.location.address ?? area,
  )}`;

  const hasBuildingInfo =
    house.rules !== null ||
    house.curfewInfo !== null ||
    house.parkingInfo !== null;

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Residence",
    name: house.name,
    url: `${SITE_URL}/nha/${house.slug}`,
    ...(house.description !== null ? { description: house.description } : {}),
    ...(galleryImages.length > 0
      ? {
          image: galleryImages
            .filter((image) => image.url !== null)
            .map((image) => absoluteUrl(image.url as string)),
        }
      : {}),
    numberOfRooms: rooms.length,
    address: locked
      ? {
          "@type": "PostalAddress",
          addressLocality: area,
          addressCountry: "VN",
        }
      : {
          "@type": "PostalAddress",
          ...(house.location.address !== null
            ? { streetAddress: house.location.address }
            : {}),
          addressLocality: area,
          addressCountry: "VN",
        },
  };

  return (
    <>
      <JsonLd data={jsonLd} />

      <Container className="pt-6">
        <Breadcrumb
          items={[
            { label: "Trang chủ", href: "/" },
            { label: "Tìm phòng", href: "/tim-phong" },
            { label: house.name },
          ]}
        />
      </Container>

      <GalleryMosaic
        images={galleryImages}
        alt={house.name}
        variant="hero"
        priority
        className="mt-4"
      />

      <Container className="py-6 lg:py-10">
        <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-semibold",
                  availableCount > 0
                    ? "bg-status-green-bg text-status-green-fg"
                    : "bg-status-gray-bg text-status-gray-fg",
                )}
              >
                {availableCount > 0
                  ? `Còn ${availableCount} phòng trống`
                  : "Hết phòng"}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-2.5 py-1 text-xs font-medium text-muted-foreground">
                <Building2 className="size-3.5" aria-hidden />
                {rooms.length} phòng
              </span>
              <PaymentChips
                allowDirectPayment={house.allowDirectPayment}
                allowPlatformPayment={house.allowPlatformPayment}
              />
            </div>

            <h1 className="text-h1 font-extrabold tracking-tight text-foreground">
              {house.name}
            </h1>
            <p className="mt-1.5 flex items-start gap-1.5 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                {locked ? area : (house.location.address ?? area)}
              </span>
            </p>
            {minPrice !== null && (
              <p className="mt-2 text-sm text-muted-foreground">
                Giá thuê từ{" "}
                <span className="font-semibold text-[var(--accent-price)]">
                  {formatMoney(minPrice, { unit: "tháng" })}
                </span>
              </p>
            )}
          </div>

          <ShareButton title={house.name} variant="default" />
        </header>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10">
          <div className="min-w-0 space-y-8">
            <Section title="Giới thiệu">
              <p className="whitespace-pre-line text-body leading-relaxed text-muted-foreground">
                {house.description ??
                  "Chủ trọ chưa cập nhật mô tả cho toà nhà này."}
              </p>
            </Section>

            {hasBuildingInfo && (
              <Section title="Nội quy & quy định">
                <dl className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface-raised">
                  {house.curfewInfo !== null && (
                    <InfoBlock
                      icon={<Clock className="size-4" aria-hidden />}
                      term="Giờ giấc"
                    >
                      {house.curfewInfo}
                    </InfoBlock>
                  )}
                  {house.rules !== null && (
                    <InfoBlock
                      icon={<ClipboardList className="size-4" aria-hidden />}
                      term="Nội quy"
                    >
                      {house.rules}
                    </InfoBlock>
                  )}
                  {house.parkingInfo !== null && (
                    <InfoBlock
                      icon={<Car className="size-4" aria-hidden />}
                      term="Chỗ để xe"
                    >
                      {house.parkingInfo}
                    </InfoBlock>
                  )}
                </dl>
              </Section>
            )}

            <Section title="Dịch vụ & chi phí">
              <ServiceList services={services} />
            </Section>

            <Section title="Vị trí">
              {locked ? (
                <LockedLocationCard area={area} />
              ) : coords !== null ? (
                <div className="space-y-3">
                  <div className="h-64 overflow-hidden rounded-xl border border-border sm:h-72">
                    <LocationMapLazy
                      latitude={coords.latitude}
                      longitude={coords.longitude}
                      label={house.name}
                      className="h-full"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <p className="text-muted-foreground">
                      {house.location.address ?? area}
                    </p>
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Mở Google Maps
                      <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-border bg-surface-raised p-4">
                  <p className="flex items-start gap-2 text-sm text-foreground">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    {house.location.address ?? area}
                  </p>
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Mở Google Maps
                    <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                </div>
              )}
            </Section>

            <Section id="phong" title="Phòng tại toà nhà">
              {sortedRooms.length === 0 ? (
                <EmptyState
                  icon={<Building2 className="size-6" aria-hidden />}
                  title="Chưa có phòng niêm yết"
                  description="Toà nhà này chưa có phòng nào được đăng. Hãy quay lại sau hoặc tìm toà nhà khác."
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {sortedRooms.map((room) => (
                    <RoomCard
                      key={room.id}
                      room={room}
                      href={`/phong/${room.id}`}
                    />
                  ))}
                </div>
              )}
            </Section>
          </div>

          <LandlordContactCard
            houseName={house.name}
            landlordName={house.landlord.name}
            phone={house.landlord.phone}
            locked={locked}
            availableCount={availableCount}
            totalRooms={rooms.length}
            minPrice={minPrice ?? "0"}
            viewRoomId={viewRoom?.id}
            allowDirectPayment={house.allowDirectPayment}
            allowPlatformPayment={house.allowPlatformPayment}
          />
        </div>
      </Container>
    </>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <h2 className="text-h2 font-bold tracking-tight text-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

function InfoBlock({
  icon,
  term,
  children,
}: {
  icon: ReactNode;
  term: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1 p-4 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
      <dt className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <span className="text-primary">{icon}</span>
        {term}
      </dt>
      <dd className="whitespace-pre-line text-sm text-foreground">{children}</dd>
    </div>
  );
}
