import Link from "next/link";
import { CreditCard, DoorOpen, Heart, MapPin } from "lucide-react";
import type { HouseCard } from "@repo/types";
import { PriceTag } from "@/components/property/price-tag";
import { ImageWithFallback } from "@/components/property/image-with-fallback";
import { cn } from "@/lib/utils";

type PropertyCardOrientation = "vertical" | "responsive" | "horizontal";

interface PropertyCardProps {
  house: HouseCard;
  href?: string;
  saved?: boolean;
  orientation?: PropertyCardOrientation;
  showPaymentBadge?: boolean;
  priority?: boolean;
  className?: string;
}

const LAYOUT_CLASS: Record<PropertyCardOrientation, string> = {
  vertical: "flex-col",
  responsive: "flex-col md:flex-row",
  horizontal: "flex-row",
};

const IMAGE_CLASS: Record<PropertyCardOrientation, string> = {
  vertical: "",
  responsive: "md:w-64 md:shrink-0",
  horizontal: "w-64 shrink-0",
};

export function PropertyCard({
  house,
  href,
  saved = false,
  orientation = "vertical",
  showPaymentBadge = false,
  priority = false,
  className,
}: PropertyCardProps) {
  const location = [house.location.wardName, house.location.districtName]
    .filter((part): part is string => part !== null && part !== "")
    .join(", ");

  const hasAvailableRooms = house.availableRoomCount > 0;

  const paymentLabel = house.allowPlatformPayment
    ? "Đặt cọc online"
    : house.allowDirectPayment
      ? "Thanh toán trực tiếp"
      : null;

  const sizes =
    orientation === "vertical"
      ? "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
      : "(max-width: 768px) 100vw, 320px";

  return (
    <Link
      href={href ?? `/nha/${house.slug}`}
      className={cn(
        "group flex overflow-hidden rounded-xl border border-border bg-surface-raised shadow-card transition-[transform,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        LAYOUT_CLASS[orientation],
        className,
      )}
    >
      <div className={cn("relative", IMAGE_CLASS[orientation])}>
        <ImageWithFallback
          src={house.primaryImageUrl}
          alt={`${house.name} tại ${location}`}
          ratio="wide"
          sizes={sizes}
          priority={priority}
          imageClassName="transition-transform duration-500 ease-out-expo group-hover:scale-[1.03]"
        />
        <span
          className={cn(
            "absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
            hasAvailableRooms
              ? "bg-status-green-bg text-status-green-fg"
              : "bg-status-gray-bg text-status-gray-fg",
          )}
        >
          <DoorOpen className="size-3.5" aria-hidden />
          {hasAvailableRooms
            ? `Còn ${house.availableRoomCount} phòng`
            : "Tạm hết phòng"}
        </span>
        {saved && (
          <span className="absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-full bg-surface-raised/90 text-destructive shadow-card backdrop-blur">
            <Heart className="size-4 fill-current" aria-hidden />
            <span className="sr-only">Đã lưu</span>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 text-h3 font-bold text-foreground group-hover:text-primary">
          {house.name}
        </h3>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="size-4 shrink-0" aria-hidden />
          <span className="line-clamp-1">
            {location !== "" ? location : house.location.provinceName}
          </span>
        </p>
        {showPaymentBadge && paymentLabel !== null && (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-status-indigo-fg">
            <CreditCard className="size-3.5" aria-hidden />
            {paymentLabel}
          </p>
        )}
        <div className="mt-auto pt-1">
          <span className="text-xs text-muted-foreground">Từ</span>
          <PriceTag amount={house.minPrice} size="md" />
        </div>
      </div>
    </Link>
  );
}
