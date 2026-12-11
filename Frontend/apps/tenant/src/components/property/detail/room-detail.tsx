import type { ReactNode } from "react";
import {
  Building2,
  ExternalLink,
  Layers,
  MapPin,
  Maximize2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { Container } from "@/components/layout/container";
import { RoomCard } from "@/components/property/room-card";
import { AmenityChips } from "@/components/property/detail/amenity-chips";
import { BookingPanel } from "@/components/property/detail/booking-card";
import { DetailError } from "@/components/property/detail/detail-error";
import { GalleryMosaic } from "@/components/property/detail/gallery-mosaic";
import { JsonLd } from "@/components/property/detail/json-ld";
import { LockedLocationCard } from "@/components/property/detail/locked-location-card";
import { LocationMapLazy } from "@/components/property/detail/location-map-lazy";
import { RoomLandlordCard } from "@/components/property/detail/room-landlord-card";
import { SaveButton } from "@/components/property/detail/save-button";
import { ServiceList } from "@/components/property/detail/service-list";
import { ShareButton } from "@/components/property/detail/share-button";
import { formatArea } from "@/lib/format";
import { getHouseDetail, getRoomDetail } from "@/lib/property-data";
import { getRoomStatusMeta } from "@/lib/room-status";
import { cn } from "@/lib/utils";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

function absoluteUrl(url: string): string {
  if (/^https?:\/\//.test(url)) {
    return url;
  }

  return `${SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function RoomDetail({ id }: { id: number }) {
  if (!Number.isInteger(id) || id <= 0) {
    notFound();
  }

  const result = await getRoomDetail(id);

  if (result.status === "not-found") {
    notFound();
  }

  if (result.status === "error") {
    return <DetailError title="Không tải được thông tin phòng" />;
  }

  const { room, house, images, amenities, services, locked } = result.data;
  const statusMeta = getRoomStatusMeta(room.status);
  const area = [house.location.wardName, house.location.districtName, house.location.provinceName]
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

  const houseResult = await getHouseDetail(house.slug);
  const houseDetail = houseResult.status === "ok" ? houseResult.data : null;

  const siblings = (houseDetail?.rooms ?? [])
    .filter((sibling) => sibling.id !== room.id)
    .sort((a, b) => {
      const rank = (status: string) => (status === "available" ? 0 : 1);
      return rank(a.status) - rank(b.status) || a.id - b.id;
    })
    .slice(0, 3);

  const galleryImages = images.map((image) => ({
    id: image.id,
    url: image.url,
  }));

  const title = `Phòng ${room.roomNumber} tại ${house.name}`;
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    house.location.address ?? area,
  )}`;

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Apartment",
    name: title,
    url: `${SITE_URL}/phong/${room.id}`,
    ...(room.description !== null ? { description: room.description } : {}),
    ...(galleryImages.length > 0
      ? {
          image: galleryImages
            .filter((image) => image.url !== null)
            .map((image) => absoluteUrl(image.url as string)),
        }
      : {}),
    numberOfRooms: 1,
    occupancy: { "@type": "QuantitativeValue", maxValue: room.maxPeople },
    floorLevel: String(room.floor),
    floorSize: {
      "@type": "QuantitativeValue",
      value: Number(room.area),
      unitCode: "MTK",
    },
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
    offers: {
      "@type": "Offer",
      url: `${SITE_URL}/phong/${room.id}`,
      price: room.priceRoom,
      priceCurrency: "VND",
      availability: statusMeta.available
        ? "https://schema.org/InStock"
        : "https://schema.org/SoldOut",
    },
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <Container className="py-6 pb-28 lg:py-10 lg:pb-10">
        <Breadcrumb
          items={[
            { label: "Trang chủ", href: "/" },
            { label: "Tìm phòng", href: "/tim-phong" },
            { label: house.name, href: `/nha/${house.slug}` },
            { label: `Phòng ${room.roomNumber}` },
          ]}
          className="mb-4"
        />

        <GalleryMosaic
          images={galleryImages}
          alt={title}
          priority
          className="mb-6"
        />

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10">
          <div className="min-w-0 space-y-8">
            <header className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-semibold",
                    statusMeta.className,
                  )}
                >
                  {statusMeta.label}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-2.5 py-1 text-xs font-medium text-muted-foreground">
                  <Layers className="size-3.5" aria-hidden />
                  Tầng {room.floor}
                </span>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h1 className="text-h1 font-extrabold tracking-tight text-foreground">
                    Phòng {room.roomNumber}
                  </h1>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                    <Link
                      href={`/nha/${house.slug}`}
                      className="inline-flex items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Building2 className="size-4" aria-hidden />
                      {house.name}
                    </Link>
                    <span aria-hidden>·</span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-4" aria-hidden />
                      {area}
                    </span>
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <ShareButton title={title} />
                  <SaveButton roomId={room.id} />
                </div>
              </div>

              <ul className="flex flex-wrap gap-x-5 gap-y-2 border-y border-border py-3 text-sm text-foreground">
                <MetaItem icon={<Maximize2 className="size-4" aria-hidden />}>
                  {formatArea(room.area)}
                </MetaItem>
                <MetaItem icon={<Users className="size-4" aria-hidden />}>
                  Tối đa {room.maxPeople} người
                </MetaItem>
                <MetaItem icon={<Users className="size-4" aria-hidden />}>
                  {room.currentPeople}/{room.maxPeople} đang ở
                </MetaItem>
              </ul>
            </header>

            <RoomLandlordCard
              landlordName={house.landlord.name}
              houseName={house.name}
              phone={house.landlord.phone}
              locked={locked}
            />

            <Section title="Mô tả">
              <p className="whitespace-pre-line text-body leading-relaxed text-muted-foreground">
                {room.description ??
                  "Chủ trọ chưa cập nhật mô tả chi tiết cho phòng này. Hãy đặt lịch xem để biết thêm."}
              </p>
            </Section>

            <Section title="Tiện ích">
              <AmenityChips amenities={amenities} />
            </Section>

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
                  <LocationFooter
                    address={house.location.address ?? area}
                    mapsHref={mapsHref}
                  />
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-border bg-surface-raised p-4">
                  <p className="flex items-start gap-2 text-sm text-foreground">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    {house.location.address ?? area}
                  </p>
                  <LocationFooter address={area} mapsHref={mapsHref} />
                </div>
              )}
            </Section>

            {siblings.length > 0 && (
              <Section
                id="phong-khac"
                title="Phòng khác tại toà nhà"
                action={
                  <Link
                    href={`/nha/${house.slug}`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Xem toà nhà
                    <ExternalLink className="size-3.5" aria-hidden />
                  </Link>
                }
              >
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {siblings.map((sibling) => (
                    <RoomCard
                      key={sibling.id}
                      room={sibling}
                      href={`/phong/${sibling.id}`}
                    />
                  ))}
                </div>
              </Section>
            )}
          </div>

          <BookingPanel
            room={{
              id: room.id,
              roomNumber: room.roomNumber,
              priceRoom: room.priceRoom,
              depositAmount: room.depositAmount,
              status: room.status,
            }}
            houseName={house.name}
            locked={locked}
            allowDirectPayment={houseDetail?.house.allowDirectPayment}
            allowPlatformPayment={houseDetail?.house.allowPlatformPayment}
          />
        </div>
      </Container>
    </>
  );
}

function Section({
  id,
  title,
  action,
  children,
}: {
  id?: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-h2 font-bold tracking-tight text-foreground">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function MetaItem({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <span className="text-muted-foreground">{icon}</span>
      {children}
    </li>
  );
}

function LocationFooter({
  address,
  mapsHref,
}: {
  address: string;
  mapsHref: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p className="text-muted-foreground">{address}</p>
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
  );
}
