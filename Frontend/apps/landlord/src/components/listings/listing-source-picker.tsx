import type {
  ListingSourceHouse,
  ListingSourceRoom,
} from "@repo/types";
import { Button } from "@repo/ui";
import { Building2, Check } from "lucide-react";
import { cn } from "../../lib/cn";
import { formatHouseLocation, formatVnd } from "../../lib/format";

export interface ListingSourcePickerProps {
  sources: readonly ListingSourceHouse[];
  selectedHouseId: number | null;
  selectedRoomId: number | null;
  onSelect: (house: ListingSourceHouse, room: ListingSourceRoom | null) => void;
  disabled?: boolean;
}

export function ListingSourcePicker({
  sources,
  selectedHouseId,
  selectedRoomId,
  onSelect,
  disabled = false,
}: ListingSourcePickerProps) {
  return (
    <div className="space-y-3">
      {sources.map((house) => {
        const houseActive = house.id === selectedHouseId;

        return (
          <div
            key={house.id}
            className={cn(
              "rounded-2xl border p-3.5 transition-colors sm:p-4",
              houseActive
                ? "border-primary bg-primary/[0.03]"
                : "border-border bg-card",
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Building2
                    className="size-4 shrink-0 text-primary"
                    strokeWidth={1.9}
                    aria-hidden
                  />
                  <p className="truncate text-sm font-semibold text-foreground">
                    {house.name}
                  </p>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {formatHouseLocation(house)}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={
                  houseActive && selectedRoomId === null ? "primary" : "outline"
                }
                onClick={() => onSelect(house, null)}
                disabled={disabled}
                leftIcon={
                  houseActive && selectedRoomId === null ? (
                    <Check className="size-3.5" strokeWidth={2.2} aria-hidden />
                  ) : undefined
                }
              >
                Chỉ chọn nhà
              </Button>
            </div>

            {house.rooms.length > 0 ? (
              <div className="mt-3 border-t border-border/70 pt-3">
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  Hoặc chọn một phòng để điền sẵn thông tin
                </p>
                <div className="flex flex-wrap gap-2">
                  {house.rooms.map((room) => {
                    const active =
                      houseActive && selectedRoomId === room.id;

                    return (
                      <button
                        key={room.id}
                        type="button"
                        aria-pressed={active}
                        disabled={disabled}
                        onClick={() => onSelect(house, room)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1.5 text-left text-xs leading-relaxed transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card text-foreground hover:border-primary/40",
                        )}
                      >
                        <span className="font-semibold">
                          Phòng {room.roomNumber}
                        </span>
                        <span
                          className={
                            active
                              ? "opacity-90"
                              : "text-muted-foreground"
                          }
                        >
                          {" "}
                          · {formatVnd(room.priceRoom)}
                          {room.area !== null && room.area !== ""
                            ? ` · ${room.area} m²`
                            : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="mt-3 border-t border-border/70 pt-3 text-xs text-muted-foreground">
                Nhà chưa có phòng — tin đăng sẽ chỉ gắn với nhà.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
