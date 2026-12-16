import { categoryLabel } from "@repo/formatters";
import type { ListingCategory, ListingTier } from "@repo/types";
import { MoneyText } from "../ui/money-text";
import { formatVnd } from "../../lib/format";
import { cn } from "../../lib/cn";
import { categoryIcon } from "./listing-utils";
import { MapPin, Maximize2, Phone, Sparkles, UserRound } from "lucide-react";

export interface ListingPreviewCardProps {
  title: string;
  category: ListingCategory;
  price: string;
  depositAmount?: string | null;
  area?: string | null;
  address: string;
  provinceName: string;
  districtName?: string | null;
  wardName?: string | null;
  description: string;
  contactName: string;
  contactPhone: string;
  images: readonly string[];
  amenities?: readonly string[];
  tier?: ListingTier;
  className?: string;
}

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value.trim() !== "";

export function ListingPreviewCard({
  title,
  category,
  price,
  depositAmount,
  area,
  address,
  provinceName,
  districtName,
  wardName,
  description,
  contactName,
  contactPhone,
  images,
  amenities = [],
  tier = "normal",
  className,
}: ListingPreviewCardProps) {
  const Icon = categoryIcon(category);
  const cover = images[0];
  const location = [address, wardName, districtName, provinceName]
    .filter(hasText)
    .join(", ");
  const priceValue = /^\d+(\.\d+)?$/.test(price.trim()) ? price.trim() : "0";

  return (
    <article
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-card shadow-card",
        className,
      )}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-primary/20 via-primary/5 to-muted">
        {cover !== undefined ? (
          <img
            src={cover}
            alt="Ảnh chính của tin đăng"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-primary/70">
            <Icon className="size-10" strokeWidth={1.5} aria-hidden />
            <span className="text-xs font-medium">Chưa có ảnh</span>
          </div>
        )}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-sm backdrop-blur">
            {categoryLabel(category)}
          </span>
          {tier === "vip" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-status-yellow-bg px-2.5 py-1 text-[11px] font-semibold text-status-yellow-fg shadow-sm">
              <Sparkles className="size-3" strokeWidth={2} aria-hidden />
              VIP
            </span>
          ) : null}
        </div>
        {images.length > 1 ? (
          <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white">
            {images.length} ảnh
          </span>
        ) : null}
      </div>

      <div className="space-y-3 p-4">
        <div>
          <h3 className="line-clamp-2 text-base leading-snug font-semibold text-foreground">
            {title.trim() !== "" ? title : "Tiêu đề tin đăng"}
          </h3>
          <p className="mt-1 flex items-start gap-1 text-xs leading-relaxed text-muted-foreground">
            <MapPin
              className="mt-0.5 size-3.5 shrink-0"
              strokeWidth={1.8}
              aria-hidden
            />
            <span className="line-clamp-2">
              {location !== "" ? location : "Địa chỉ sẽ hiển thị tại đây"}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-2">
          <MoneyText
            value={priceValue}
            unit="/tháng"
            className="text-lg font-bold"
          />
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {hasText(area) ? (
              <span className="inline-flex items-center gap-1">
                <Maximize2 className="size-3.5" strokeWidth={1.8} aria-hidden />
                {area} m²
              </span>
            ) : null}
            {hasText(depositAmount) ? (
              <span>· Cọc {formatVnd(depositAmount)}</span>
            ) : null}
          </div>
        </div>

        <p className="line-clamp-4 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
          {description.trim() !== ""
            ? description
            : "Mô tả chi tiết về phòng, tiện ích và điều kiện thuê sẽ hiển thị ở đây."}
        </p>

        {amenities.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {amenities.slice(0, 6).map((amenity) => (
              <span
                key={amenity}
                className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
              >
                {amenity}
              </span>
            ))}
            {amenities.length > 6 ? (
              <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                +{amenities.length - 6}
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs">
          <div className="min-w-0">
            <p className="flex items-center gap-1 truncate font-medium text-foreground">
              <UserRound
                className="size-3.5 shrink-0"
                strokeWidth={1.8}
                aria-hidden
              />
              {contactName.trim() !== "" ? contactName : "Người liên hệ"}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-muted-foreground">
              <Phone
                className="size-3.5 shrink-0"
                strokeWidth={1.8}
                aria-hidden
              />
              {contactPhone.trim() !== "" ? contactPhone : "Số điện thoại"}
            </p>
          </div>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            Xem trước tin đăng
          </span>
        </div>
      </div>
    </article>
  );
}
