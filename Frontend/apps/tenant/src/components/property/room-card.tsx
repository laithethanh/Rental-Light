"use client";

import Link from "next/link";
import { Heart, MapPin, Users } from "lucide-react";
import { PriceTag } from "@/components/property/price-tag";
import { ImageWithFallback } from "@/components/property/image-with-fallback";
import { cn } from "@/lib/utils";

export interface RoomCardData {
  id: number;
  roomNumber: string;
  priceRoom: string;
  area: string;
  maxPeople: number;
  currentPeople: number;
  primaryImageUrl: string | null;
  status: string;
  description?: string | null;
}

interface RoomCardProps {
  room: RoomCardData;
  houseName?: string;
  href?: string;
  saved?: boolean;
  onToggleSave?: (roomId: number) => void;
  className?: string;
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  available: { label: "Còn trống", className: "bg-status-green-bg text-status-green-fg" },
  full: { label: "Đã thuê", className: "bg-status-gray-bg text-status-gray-fg" },
  rented: { label: "Đã thuê", className: "bg-status-gray-bg text-status-gray-fg" },
  maintenance: { label: "Bảo trì", className: "bg-status-yellow-bg text-status-yellow-fg" },
};

export function RoomCard({
  room,
  houseName,
  href,
  saved = false,
  onToggleSave,
  className,
}: RoomCardProps) {
  const status = STATUS_META[room.status] ?? {
    label: room.status,
    className: "bg-status-gray-bg text-status-gray-fg",
  };

  return (
    <div
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border border-border bg-surface-raised shadow-card transition-[transform,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-pop",
        className,
      )}
    >
      <div className="relative">
        <ImageWithFallback
          src={room.primaryImageUrl}
          alt={
            houseName !== undefined
              ? `Phòng ${room.roomNumber} — ${houseName}`
              : `Phòng ${room.roomNumber}`
          }
          ratio="room"
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          imageClassName="transition-transform duration-500 ease-out-expo group-hover:scale-[1.03]"
        />
        <span
          className={cn(
            "absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-semibold",
            status.className,
          )}
        >
          {status.label}
        </span>
        {onToggleSave !== undefined && (
          <button
            type="button"
            onClick={() => onToggleSave(room.id)}
            aria-pressed={saved}
            aria-label={saved ? "Bỏ lưu phòng" : "Lưu phòng"}
            className="absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-full bg-surface-raised/90 text-foreground shadow-card backdrop-blur transition-colors hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Heart
              className={cn("size-4", saved && "fill-destructive text-destructive")}
              aria-hidden
            />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-h3 font-bold text-foreground">
            Phòng {room.roomNumber}
          </h3>
          <span className="text-sm text-muted-foreground">{room.area} m²</span>
        </div>
        {houseName !== undefined && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-4 shrink-0" aria-hidden />
            <span className="line-clamp-1">{houseName}</span>
          </p>
        )}
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Users className="size-4 shrink-0" aria-hidden />
          {room.currentPeople}/{room.maxPeople} người
        </p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <PriceTag amount={room.priceRoom} size="md" />
          <Link
            href={href ?? `/phong/${room.id}`}
            className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Chi tiết
          </Link>
        </div>
      </div>
    </div>
  );
}
