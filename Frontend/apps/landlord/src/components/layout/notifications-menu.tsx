import { IconButton } from "@repo/ui";
import { Bell, BellRing } from "lucide-react";
import { useDropdown } from "./use-dropdown";

export function NotificationsMenu() {
  const { open, toggle, containerRef } = useDropdown<HTMLDivElement>();

  return (
    <div ref={containerRef} className="relative">
      <IconButton
        label="Thông báo"
        variant="outline"
        size="md"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        className="relative bg-card"
        icon={
          <>
            <Bell className="size-[18px]" strokeWidth={1.9} aria-hidden />
            <span
              className="absolute top-1.5 right-1.5 size-2 rounded-full bg-finance-outstanding ring-2 ring-card"
              aria-hidden
            />
          </>
        }
      />

      {open ? (
        <div
          role="menu"
          aria-label="Thông báo"
          className="fixed inset-x-3 top-[calc(var(--topbar-height)+0.5rem)] z-50 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-pop animate-console-scale-in sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-80"
        >
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-full bg-finance-outstanding/10 text-finance-outstanding">
              <BellRing className="size-4" strokeWidth={1.9} aria-hidden />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">Thông báo</p>
              <p className="text-xs text-muted-foreground">Chưa có thông báo mới</p>
            </div>
          </div>
          <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
            Trung tâm thông báo sẽ được kết nối ở giai đoạn tiếp theo. Hiện chưa có
            cập nhật nào cần bạn xử lý.
          </p>
        </div>
      ) : null}
    </div>
  );
}
