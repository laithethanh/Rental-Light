import { StatusBadge } from "@repo/ui";
import {
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useId } from "react";
import { useNavigate } from "react-router-dom";
import { useHouseContext } from "../../lib/house-context";
import { getErrorMessage } from "../../lib/errors";
import { formatHouseLocation } from "../../lib/format";
import { cn } from "../../lib/cn";
import { useDropdown } from "../layout/use-dropdown";

export interface HouseSwitcherProps {
  className?: string;
}

export function HouseSwitcher({ className }: HouseSwitcherProps) {
  const {
    houses,
    selectedHouseId,
    selectedHouse,
    selectHouse,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useHouseContext();
  const navigate = useNavigate();
  const listboxId = useId();
  const { open, close, toggle, containerRef } = useDropdown<HTMLDivElement>();

  if (isLoading) {
    return (
      <div
        role="status"
        className={cn(
          "inline-flex h-9 min-w-0 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-xs text-muted-foreground",
          className,
        )}
      >
        <Loader2 className="size-4 shrink-0 animate-spin" strokeWidth={1.9} aria-hidden />
        <span className="truncate">Đang tải nhà...</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div ref={containerRef} className={cn("relative min-w-0", className)}>
        <button
          type="button"
          onClick={toggle}
          aria-haspopup="menu"
          aria-expanded={open}
          className="inline-flex h-9 max-w-full items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 text-xs font-medium text-destructive transition-colors outline-none hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <AlertTriangle className="size-4 shrink-0" strokeWidth={1.9} aria-hidden />
          <span className="truncate">Lỗi tải nhà</span>
          <ChevronDown className="size-3.5 shrink-0" aria-hidden />
        </button>
        {open ? (
          <div className="fixed inset-x-3 top-[calc(var(--topbar-height)+0.5rem)] z-50 rounded-xl border border-border bg-card p-3 text-card-foreground shadow-pop sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-80">
            <p className="text-sm font-medium text-foreground">Không thể tải danh sách nhà</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {getErrorMessage(
                error,
                "Không thể tải danh sách nhà. Vui lòng kiểm tra kết nối và thử lại.",
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                refetch();
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw
                className={cn("size-3.5", isFetching && "animate-spin")}
                strokeWidth={1.9}
                aria-hidden
              />
              Thử lại
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  if (houses.length === 0) {
    return (
      <button
        type="button"
        onClick={() => navigate("/houses")}
        className={cn(
          "inline-flex h-9 min-w-0 items-center gap-1.5 rounded-lg border border-dashed border-border bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors outline-none hover:border-primary/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
        title="Bạn chưa có nhà trọ nào. Nhấn để tạo nhà mới."
      >
        <Plus className="size-4 shrink-0" strokeWidth={1.9} aria-hidden />
        <span className="truncate">Thêm nhà đầu tiên</span>
      </button>
    );
  }

  const locationText =
    selectedHouse === null
      ? null
      : [selectedHouse.districtName, selectedHouse.provinceName]
          .filter((part): part is string => Boolean(part && part.trim() !== ""))
          .join(", ");

  return (
    <div ref={containerRef} className={cn("relative min-w-0", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={toggle}
        className="inline-flex h-9 w-full min-w-0 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-left text-card-foreground shadow-sm transition-colors outline-none hover:border-primary/40 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Building2
          className="size-4 shrink-0 text-primary"
          strokeWidth={1.9}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-foreground sm:text-sm">
            {selectedHouse?.name ?? "Chọn nhà trọ"}
          </span>
          {locationText !== null && locationText !== "" ? (
            <span className="hidden truncate text-[11px] leading-tight text-muted-foreground sm:block">
              {locationText}
            </span>
          ) : null}
        </span>
        {isFetching ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-hidden />
        ) : (
          <ChevronDown
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform",
              open && "rotate-180",
            )}
            aria-hidden
          />
        )}
      </button>

      {open ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Chọn nhà trọ làm việc"
          className="fixed inset-x-3 top-[calc(var(--topbar-height)+0.5rem)] z-50 max-h-[min(420px,70dvh)] overflow-y-auto rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-pop animate-console-scale-in sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-80"
        >
          {houses.map((house) => {
            const active = house.id === selectedHouseId;
            return (
              <button
                key={house.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  selectHouse(house.id);
                  close();
                }}
                className={cn(
                  "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "bg-primary/10" : "hover:bg-muted",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg",
                    active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                  )}
                  aria-hidden
                >
                  {active ? (
                    <Check className="size-3.5" strokeWidth={2.1} />
                  ) : (
                    <Building2 className="size-3.5" strokeWidth={1.9} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-foreground">
                      {house.name}
                    </span>
                    <StatusBadge
                      domain="listing"
                      status={house.listingStatus}
                      className="shrink-0"
                    />
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {formatHouseLocation(house)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

