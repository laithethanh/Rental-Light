import type {
  ListingSourceHouse,
  ListingSourceRoom,
} from "@repo/types";
import { Button } from "@repo/ui";
import { Building2, Check, DoorOpen, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "../../lib/cn";
import { formatHouseLocation, formatVnd } from "../../lib/format";
import { Select } from "../ui/select";

export interface ListingSourcePickerProps {
  sources: readonly ListingSourceHouse[];
  selectedHouseId: number | null;
  selectedRoomId: number | null;
  onSelect: (house: ListingSourceHouse, room: ListingSourceRoom | null) => void;
  disabled?: boolean;
}

const normalize = (value: string): string =>
  value
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function ListingSourcePicker({
  sources,
  selectedHouseId,
  selectedRoomId,
  onSelect,
  disabled = false,
}: ListingSourcePickerProps) {
  const [roomSearch, setRoomSearch] = useState("");

  const selectedHouse = useMemo(
    () => sources.find((house) => house.id === selectedHouseId) ?? null,
    [sources, selectedHouseId],
  );
  const rooms = useMemo(() => selectedHouse?.rooms ?? [], [selectedHouse]);

  const filteredRooms = useMemo(() => {
    const keyword = normalize(roomSearch.trim());
    if (keyword === "") return rooms;
    return rooms.filter((room) => {
      const haystack = normalize(
        [room.roomNumber, formatVnd(room.priceRoom), room.area ?? ""].join(" "),
      );
      return haystack.includes(keyword);
    });
  }, [rooms, roomSearch]);

  return (
    <div className="space-y-4">
      <Select
        label="1. Chọn nhà nguồn"
        value={selectedHouseId === null ? "" : String(selectedHouseId)}
        onChange={(event) => {
          const nextId = Number(event.target.value);
          const nextHouse =
            sources.find((house) => house.id === nextId) ?? null;
          if (nextHouse === null) return;
          setRoomSearch("");
          onSelect(nextHouse, null);
        }}
        disabled={disabled}
        placeholder="Chọn nhà nguồn"
        aria-label="Chọn nhà làm nguồn tin"
      >
        {sources.map((house) => (
          <option key={house.id} value={String(house.id)}>
            {house.name} · {house.rooms.length} phòng
          </option>
        ))}
      </Select>

      {selectedHouse === null ? (
        <p className="rounded-xl border border-dashed border-border bg-muted/30 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
          Chọn nhà trước để xem danh sách phòng có thể gắn vào tin đăng.
        </p>
      ) : (
        <>
          <div className="rounded-2xl border border-primary bg-primary/[0.03] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Building2
                    className="size-4 shrink-0 text-primary"
                    strokeWidth={1.9}
                    aria-hidden
                  />
                  <p className="truncate text-sm font-semibold text-foreground">
                    {selectedHouse.name}
                  </p>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {formatHouseLocation(selectedHouse)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {selectedRoomId === null
                    ? "Tin sẽ gắn với nhà này (chưa chọn phòng cụ thể)."
                    : "Tin sẽ gắn với phòng đã chọn bên dưới."}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={selectedRoomId === null ? "primary" : "outline"}
                onClick={() => onSelect(selectedHouse, null)}
                disabled={disabled}
                leftIcon={
                  selectedRoomId === null ? (
                    <Check
                      className="size-3.5"
                      strokeWidth={2.2}
                      aria-hidden
                    />
                  ) : (
                    <Building2
                      className="size-3.5"
                      strokeWidth={1.9}
                      aria-hidden
                    />
                  )
                }
              >
                Chỉ chọn nhà
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                2. Chọn phòng (tuỳ chọn)
              </h3>
              {rooms.length > 0 ? (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {filteredRooms.length}/{rooms.length} phòng
                </span>
              ) : null}
            </div>

            {rooms.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Nhà chưa có phòng — tin đăng sẽ chỉ gắn với nhà.
              </p>
            ) : (
              <>
                <div className="relative mt-3">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.9}
                    aria-hidden
                  />
                  <input
                    type="search"
                    value={roomSearch}
                    onChange={(event) => setRoomSearch(event.target.value)}
                    placeholder="Tìm phòng theo số phòng hoặc giá thuê..."
                    aria-label="Tìm phòng nguồn"
                    className={cn(
                      "h-9 w-full rounded-lg border border-border bg-background pr-8 pl-9 text-sm text-foreground transition-colors outline-none",
                      "placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30",
                    )}
                  />
                  {roomSearch !== "" ? (
                    <button
                      type="button"
                      aria-label="Xoá tìm kiếm phòng"
                      onClick={() => setRoomSearch("")}
                      className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <X className="size-3.5" strokeWidth={2} aria-hidden />
                    </button>
                  ) : null}
                </div>

                {filteredRooms.length === 0 ? (
                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    Không tìm thấy phòng phù hợp với “{roomSearch.trim()}”.
                  </p>
                ) : (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {filteredRooms.map((room) => {
                      const active = room.id === selectedRoomId;
                      return (
                        <button
                          key={room.id}
                          type="button"
                          aria-pressed={active}
                          disabled={disabled}
                          onClick={() => onSelect(selectedHouse, room)}
                          className={cn(
                            "flex items-start gap-2 rounded-xl border px-3 py-2.5 text-left text-xs leading-relaxed transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground hover:border-primary/40",
                          )}
                        >
                          <DoorOpen
                            className={cn(
                              "mt-0.5 size-3.5 shrink-0",
                              active ? "opacity-90" : "text-muted-foreground",
                            )}
                            strokeWidth={1.9}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold">
                              Phòng {room.roomNumber}
                            </span>
                            <span
                              className={cn(
                                "block",
                                active
                                  ? "opacity-90"
                                  : "text-muted-foreground",
                              )}
                            >
                              {formatVnd(room.priceRoom)}
                              {room.area !== null && room.area !== ""
                                ? ` · ${room.area} m²`
                                : ""}
                            </span>
                          </span>
                          {active ? (
                            <Check
                              className="mt-0.5 size-3.5 shrink-0"
                              strokeWidth={2.2}
                              aria-hidden
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
