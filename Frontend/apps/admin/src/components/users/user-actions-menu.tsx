import type { AdminUserListItem } from "@repo/types";
import { IconButton } from "@repo/ui";
import { Eye, Lock, MoreHorizontal, ShieldCheck, Unlock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/cn";

const MENU_WIDTH = 208;
const MENU_GAP = 6;
const EDGE = 8;
const ITEM_HEIGHT = 38;

export interface UserActionsMenuProps {
  user: AdminUserListItem;
  canManageStatus: boolean;
  canAssignRole: boolean;
  isSelf: boolean;
  onView: () => void;
  onToggleStatus: () => void;
  onAssignRole: () => void;
}

export function UserActionsMenu({
  user,
  canManageStatus,
  canAssignRole,
  isSelf,
  onView,
  onToggleStatus,
  onAssignRole,
}: UserActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(
    null,
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const isLocked = user.status === "locked";
  const selfLocked = isSelf && !isLocked;
  const showAssignRole = canAssignRole && !isSelf && !isLocked;

  const placeMenu = () => {
    const trigger = triggerRef.current;
    if (trigger === null) return;

    const rect = trigger.getBoundingClientRect();
    const itemCount =
      1 + (canManageStatus ? 1 : 0) + (showAssignRole ? 1 : 0);
    const estimatedHeight = itemCount * ITEM_HEIGHT + 12;
    const maxLeft = Math.max(EDGE, window.innerWidth - MENU_WIDTH - EDGE);
    const left = Math.min(Math.max(EDGE, rect.right - MENU_WIDTH), maxLeft);
    const fitsBelow =
      rect.bottom + MENU_GAP + estimatedHeight <= window.innerHeight - EDGE;
    const top = fitsBelow
      ? rect.bottom + MENU_GAP
      : Math.max(EDGE, rect.top - MENU_GAP - estimatedHeight);

    setPosition({ top, left });
  };

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const closeMenu = () => setOpen(false);

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", closeMenu);
    window.addEventListener("scroll", closeMenu, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", closeMenu);
      window.removeEventListener("scroll", closeMenu, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    menuRef.current
      ?.querySelector<HTMLButtonElement>(
        '[role="menuitem"]:not([disabled])',
      )
      ?.focus();
  }, [open]);

  return (
    <>
      <IconButton
        ref={triggerRef}
        size="sm"
        variant="ghost"
        label={`Thao tác với ${user.fullName}`}
        icon={<MoreHorizontal aria-hidden />}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          if (open) {
            setOpen(false);
            return;
          }
          placeMenu();
          setOpen(true);
        }}
        onKeyDown={(event) => event.stopPropagation()}
        className={cn(open && "bg-muted text-foreground")}
      />

      {open && position !== null
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={`Thao tác với ${user.fullName}`}
              style={{
                top: position.top,
                left: position.left,
                width: MENU_WIDTH,
              }}
              className="fixed z-[90] rounded-xl border border-border bg-card p-1 shadow-pop animate-console-scale-in"
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-foreground transition-colors outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => {
                  setOpen(false);
                  onView();
                }}
              >
                <Eye className="size-4 text-muted-foreground" aria-hidden />
                Xem chi tiết
              </button>

              {showAssignRole ? (
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-foreground transition-colors outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => {
                    setOpen(false);
                    onAssignRole();
                  }}
                >
                  <ShieldCheck
                    className="size-4 text-muted-foreground"
                    aria-hidden
                  />
                  Gán vai trò
                </button>
              ) : null}

              {canManageStatus ? (
                <button
                  type="button"
                  role="menuitem"
                  aria-disabled={selfLocked || undefined}
                  title={
                    selfLocked
                      ? "Bạn không thể tự khóa tài khoản của mình."
                      : undefined
                  }
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selfLocked
                      ? "cursor-not-allowed text-destructive opacity-50"
                      : isLocked
                        ? "text-foreground hover:bg-muted focus-visible:bg-muted"
                        : "text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10",
                  )}
                  onClick={() => {
                    if (selfLocked) return;
                    setOpen(false);
                    onToggleStatus();
                  }}
                >
                  {isLocked ? (
                    <Unlock
                      className="size-4 text-muted-foreground"
                      aria-hidden
                    />
                  ) : (
                    <Lock className="size-4" aria-hidden />
                  )}
                  {isLocked ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                </button>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
