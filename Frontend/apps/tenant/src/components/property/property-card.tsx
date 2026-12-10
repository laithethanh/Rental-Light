import Link from "next/link";
import { MapPin, DoorOpen, Heart } from "lucide-react";
import type { HouseCard } from "@repo/types";
import { PriceTag } from "@/components/property/price-tag";
import { ImageWithFallback } from "@/components/property/image-with-fallback";
import { cn } from "@/lib/utils";

interface PropertyCardProps {
  house: HouseCard;
  href?: string;
  saved?: boolean;
  className?: string;
}

export function PropertyCard({
  house,
  href,
  saved = false,
  className,
}: PropertyCardProps) {
  const location = [house.location.wardName, house.location.districtName]
    .filter((part) => part !== "")
    .join(", ");

  return (
    <Link
      href={href ?? `/nha/${house.slug}`}
      className={cn(
        "group flex flex-col overflow-hidden rounded-xl border border-border bg-surface-raised shadow-card transition-[transform,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <div className="relative">
        <ImageWithFallback
          src={house.primaryImageUrl}
          alt={`${house.name} tại ${location}`}
          ratio="wide"
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          imageClassName="transition-transform duration-500 ease-out-expo group-hover:scale-[1.03]"
        />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-status-green-bg px-2.5 py-1 text-xs font-semibold text-status-green-fg">
          <DoorOpen className="size-3.5" aria-hidden />
          Còn {house.availableRoomCount} phòng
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
        <div className="mt-auto pt-1">
          <span className="text-xs text-muted-foreground">Từ</span>
          <PriceTag amount={house.minPrice} size="md" />
        </div>
      </div>
    </Link>
  );
}
