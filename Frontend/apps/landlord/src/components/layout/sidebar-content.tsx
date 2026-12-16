import { IconButton } from "@repo/ui";
import { ExternalLink, House, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useLandlordSubscriptions } from "../../hooks/use-landlord-subscriptions";
import { usePermissions } from "../../hooks/use-permissions";
import { cn } from "../../lib/cn";
import { useHouseContext } from "../../lib/house-context";
import {
  NAV_GROUPS,
  isNavItemActive,
  resolveNavHref,
} from "./navigation";

const TENANT_APP_URL = (
  import.meta.env.VITE_TENANT_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

export interface SidebarContentProps {
  onNavigate?: () => void;
  onClose?: () => void;
  collapsed?: boolean;
}

export function SidebarContent({
  onNavigate,
  onClose,
  collapsed = false,
}: SidebarContentProps) {
  const { selectedHouseId } = useHouseContext();
  const { has, isLoading, isError } = usePermissions();
  const { lockedSubscriptions, warningSubscriptions } =
    useLandlordSubscriptions();
  const location = useLocation();
  const subscriptionBadge: "locked" | "warning" | null =
    lockedSubscriptions.length > 0
      ? "locked"
      : warningSubscriptions.length > 0
        ? "warning"
        : null;

  const canShow = (permission: string | undefined): boolean => {
    if (permission === undefined) return true;
    if (isLoading || isError) return true;
    return has(permission);
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-sidebar text-sidebar-foreground">
      <div
        className={cn(
          "flex h-[var(--topbar-height)] shrink-0 items-center border-b border-sidebar-border",
          collapsed ? "justify-center px-2" : "gap-2.5 px-4",
        )}
      >
        <span
          className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2f6bf0] to-[#1e3a8a] text-white shadow-lg shadow-black/25 ring-1 ring-white/15"
          aria-hidden
        >
          <House className="size-[18px]" strokeWidth={2.2} />
          <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-emerald-400 ring-2 ring-sidebar" />
        </span>
        {!collapsed ? (
          <span className="flex min-w-0 flex-1 flex-col leading-none">
            <span className="text-base font-extrabold tracking-tight text-sidebar-accent-foreground">
              Trợ Tất
            </span>
            <span className="mt-1 text-[11px] font-medium tracking-wide text-sidebar-foreground">
              Cổng chủ trọ
            </span>
          </span>
        ) : null}
        {onClose !== undefined && !collapsed ? (
          <IconButton
            size="sm"
            label="Đóng menu"
            onClick={onClose}
            className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            icon={<X className="size-4" strokeWidth={1.9} aria-hidden />}
          />
        ) : null}
      </div>

      <nav
        aria-label="Điều hướng chính"
        className={cn(
          "min-h-0 flex-1 overflow-y-auto py-4",
          collapsed ? "px-2" : "px-3",
        )}
      >
        <div className="space-y-5">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) =>
              canShow(item.permission),
            );
            if (visibleItems.length === 0) return null;

            return (
              <div key={group.id}>
                {group.label !== null && !collapsed ? (
                  <p className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-[0.12em] text-sidebar-foreground/60 uppercase">
                    {group.label}
                  </p>
                ) : null}
                {group.label !== null && collapsed ? (
                  <div
                    className="mx-auto mb-1.5 h-px w-6 bg-sidebar-border"
                    aria-hidden
                  />
                ) : null}
                <ul className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const href = resolveNavHref(item, selectedHouseId);
                    const active = isNavItemActive(
                      item,
                      location.pathname,
                      selectedHouseId,
                    );
                    const Icon = item.icon;
                    const itemBadge =
                      item.group === "account" && item.path === "subscription"
                        ? subscriptionBadge
                        : null;

                    return (
                      <li key={item.path}>
                        <Link
                          to={href}
                          onClick={onNavigate}
                          aria-current={active ? "page" : undefined}
                          title={collapsed ? item.label : undefined}
                          className={cn(
                            "group relative flex items-center rounded-lg text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-primary/70",
                            collapsed
                              ? "justify-center px-0 py-2.5"
                              : "gap-2.5 px-2.5 py-2",
                            active
                              ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                              : "text-sidebar-foreground hover:bg-[var(--sidebar-hover)] hover:text-sidebar-accent-foreground",
                          )}
                        >
                          <Icon
                            className={cn(
                              "size-[18px] shrink-0",
                              active
                                ? "text-sidebar-primary"
                                : "text-sidebar-foreground/70 group-hover:text-sidebar-primary",
                            )}
                            strokeWidth={1.9}
                            aria-hidden
                          />
                          {collapsed ? (
                            <span className="sr-only">{item.label}</span>
                          ) : (
                            <span className="truncate">{item.label}</span>
                          )}
                          {itemBadge !== null ? (
                            <span
                              className={cn(
                                "size-2 shrink-0 rounded-full ring-2 ring-sidebar",
                                collapsed
                                  ? "absolute top-1 right-1"
                                  : "ml-auto",
                                itemBadge === "locked"
                                  ? "bg-status-red-fg"
                                  : "bg-status-yellow-fg",
                              )}
                              title={
                                itemBadge === "locked"
                                  ? "Có nhà đang bị khóa do chưa thanh toán phí quản lý"
                                  : "Có nhà sắp đến hạn thanh toán phí quản lý"
                              }
                            >
                              <span className="sr-only">
                                {itemBadge === "locked"
                                  ? "Cần thanh toán phí quản lý"
                                  : "Sắp đến hạn thanh toán phí quản lý"}
                              </span>
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </nav>

      <div
        className={cn(
          "shrink-0 border-t border-sidebar-border",
          collapsed ? "p-2" : "p-3",
        )}
      >
        <a
          href={`${TENANT_APP_URL}/dang-tin`}
          target="_blank"
          rel="noreferrer"
          title={collapsed ? "Cổng người thuê" : undefined}
          className={cn(
            "flex items-center rounded-lg text-sm font-medium text-sidebar-foreground transition-colors outline-none hover:bg-[var(--sidebar-hover)] hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-primary/70",
            collapsed
              ? "justify-center px-0 py-2.5"
              : "gap-2.5 px-2.5 py-2",
          )}
        >
          <ExternalLink className="size-[18px] shrink-0" strokeWidth={1.9} aria-hidden />
          {collapsed ? (
            <span className="sr-only">Cổng người thuê</span>
          ) : (
            <>
              <span className="min-w-0 flex-1 truncate">Cổng người thuê</span>
              <span className="rounded-full border border-sidebar-border px-1.5 py-0.5 text-[10px] text-sidebar-foreground/70">
                Mở
              </span>
            </>
          )}
        </a>
      </div>
    </div>
  );
}
