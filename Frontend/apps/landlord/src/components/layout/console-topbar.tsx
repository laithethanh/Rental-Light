import { IconButton } from "@repo/ui";
import { useTheme } from "@repo/ui/vite";
import {
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
} from "lucide-react";
import { useLocation } from "react-router-dom";
import { HouseSwitcher } from "../ui/house-switcher";
import { getPageTitle } from "./navigation";
import { NotificationsMenu } from "./notifications-menu";
import { QuickActions } from "./quick-actions";
import { UserMenu } from "./user-menu";

export interface ConsoleTopbarProps {
  onOpenMenu: () => void;
  onLogoutRequest: () => void;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

export function ConsoleTopbar({
  onOpenMenu,
  onLogoutRequest,
  sidebarCollapsed,
  onToggleSidebar,
}: ConsoleTopbarProps) {
  const location = useLocation();
  const { dark, toggle } = useTheme();
  const pageTitle = getPageTitle(location.pathname);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
      <div className="flex h-[var(--topbar-height)] items-center gap-2 px-3 sm:px-4 lg:px-6">
        <IconButton
          label="Mở menu điều hướng"
          variant="outline"
          size="md"
          onClick={onOpenMenu}
          className="shrink-0 bg-card lg:hidden"
          icon={<Menu className="size-[18px]" strokeWidth={1.9} aria-hidden />}
        />
        <IconButton
          label={
            sidebarCollapsed
              ? "Mở rộng thanh điều hướng"
              : "Thu gọn thanh điều hướng"
          }
          variant="outline"
          size="md"
          onClick={onToggleSidebar}
          aria-expanded={!sidebarCollapsed}
          className="hidden shrink-0 bg-card lg:inline-flex"
          icon={
            sidebarCollapsed ? (
              <PanelLeftOpen
                className="size-[18px]"
                strokeWidth={1.9}
                aria-hidden
              />
            ) : (
              <PanelLeftClose
                className="size-[18px]"
                strokeWidth={1.9}
                aria-hidden
              />
            )
          }
        />

        <p className="hidden min-w-0 truncate text-sm font-semibold text-foreground md:block">
          {pageTitle}
        </p>

        <div className="min-w-0 flex-1 md:ml-2 md:w-60 md:flex-none">
          <HouseSwitcher className="w-full" />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <QuickActions />
          <NotificationsMenu />
          <IconButton
            label={dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
            variant="outline"
            size="md"
            onClick={toggle}
            className="bg-card"
            icon={
              dark ? (
                <Sun className="size-[18px]" strokeWidth={1.9} aria-hidden />
              ) : (
                <Moon className="size-[18px]" strokeWidth={1.9} aria-hidden />
              )
            }
          />
          <UserMenu onLogoutRequest={onLogoutRequest} />
        </div>
      </div>
    </header>
  );
}
