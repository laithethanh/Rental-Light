import { IconButton } from "@repo/ui";
import {
  FileSignature,
  Loader2,
  Plus,
  ReceiptText,
  DoorOpen,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { usePermissions } from "@repo/ui/vite";
import { cn } from "../../lib/cn";
import { useHouseContext } from "../../lib/house-context";
import { useHouseWritable } from "../../hooks/use-house-writable";
import { PERMISSION_CODES } from "@repo/types";
import { useDropdown } from "./use-dropdown";

interface QuickAction {
  label: string;
  icon: typeof Plus;
  permission: string;
  requiresHouse: boolean;
  href: (houseId: number | null) => string;
}

const ACTIONS: readonly QuickAction[] = [
  {
    label: "Thêm nhà",
    icon: Plus,
    permission: PERMISSION_CODES.HOUSE_CREATE,
    requiresHouse: false,
    href: () => "/houses?action=create",
  },
  {
    label: "Thêm phòng",
    icon: DoorOpen,
    permission: PERMISSION_CODES.ROOM_MANAGE,
    requiresHouse: true,
    href: (houseId) => `/houses/${houseId ?? ""}/rooms?action=create`,
  },
  {
    label: "Tạo hợp đồng",
    icon: FileSignature,
    permission: PERMISSION_CODES.CONTRACT_MANAGE,
    requiresHouse: true,
    href: (houseId) => `/houses/${houseId ?? ""}/contracts/new`,
  },
  {
    label: "Tạo hóa đơn",
    icon: ReceiptText,
    permission: PERMISSION_CODES.BILL_MANAGE,
    requiresHouse: true,
    href: (houseId) => `/houses/${houseId ?? ""}/bills?action=create`,
  },
];

export function QuickActions() {
  const navigate = useNavigate();
  const { selectedHouseId } = useHouseContext();
  const { has, isLoading } = usePermissions();
  const houseWritable = useHouseWritable(selectedHouseId);
  const { open, toggle, close, containerRef } = useDropdown<HTMLDivElement>();

  return (
    <div ref={containerRef} className="relative hidden sm:block">
      <IconButton
        label="Thao tác nhanh"
        variant="outline"
        size="md"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        className="bg-card"
        icon={<Plus className="size-[18px]" strokeWidth={1.9} aria-hidden />}
      />

      {open ? (
        <div
          role="menu"
          aria-label="Thao tác nhanh"
          className="absolute top-full right-0 z-50 mt-2 w-64 rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-pop animate-console-scale-in"
        >
          <p className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            Thao tác nhanh
          </p>
          {ACTIONS.map((action) => {
            const missingHouse = action.requiresHouse && selectedHouseId === null;
            const missingPermission = !isLoading && !has(action.permission);
            const houseLocked = action.requiresHouse && houseWritable.locked;
            const disabled =
              isLoading || missingHouse || missingPermission || houseLocked;
            const disabledReason = isLoading
              ? "Đang tải quyền..."
              : missingPermission
                ? "Bạn không có quyền thực hiện thao tác này."
                : missingHouse
                  ? "Chọn nhà trước khi thực hiện."
                  : houseLocked
                    ? "Gói quản lý của nhà đang bị khóa. Thanh toán để tiếp tục."
                    : undefined;
            const Icon = action.icon;

            return (
              <button
                key={action.label}
                type="button"
                role="menuitem"
                disabled={disabled}
                title={disabledReason}
                onClick={() => {
                  if (disabled) return;
                  navigate(action.href(selectedHouseId));
                  close();
                }}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  disabled
                    ? "cursor-not-allowed text-muted-foreground/60"
                    : "text-foreground hover:bg-muted",
                )}
              >
                {isLoading ? (
                  <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
                ) : (
                  <Icon className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.9} aria-hidden />
                )}
                <span className="min-w-0 flex-1 truncate">{action.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
