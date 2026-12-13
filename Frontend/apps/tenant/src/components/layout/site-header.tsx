"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Brand } from "@/components/layout/brand";
import { Container } from "@/components/layout/container";
import { NotificationBell } from "@/components/layout/notification-bell";
import {
  SiteHeaderSheet,
  type NavItem,
} from "@/components/layout/site-header-sheet";
import { UserMenu } from "@/components/layout/user-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { loginHref, registerHref } from "@/lib/auth-redirect";
import { cn } from "@/lib/utils";

const NAV_ITEMS: NavItem[] = [
  { label: "Tìm phòng", href: "/tim-phong" },
  { label: "Về chúng tôi", href: "/ve-chung-toi" },
  { label: "Liên hệ", href: "/lien-he" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { status } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-header border-b border-border/70 bg-surface/85 shadow-header backdrop-blur supports-[backdrop-filter]:bg-surface/70">
        <Container className="flex h-16 items-center gap-4 lg:h-[72px]">
          <Brand showTagline className="shrink-0" />

          <nav aria-label="Chính" className="ml-4 hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-primary" />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/dang-tin"
              className="hidden items-center rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover sm:inline-flex"
            >
              Đăng tin
            </Link>
            <Link
              href="/bang-gia"
              className="hidden rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 md:inline-flex"
            >
              Bảng giá
            </Link>
            {status === "authenticated" && <NotificationBell />}
            <ThemeToggle />
            {status === "authenticated" ? (
              <UserMenu />
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Button
                  variant="ghost"
                  nativeButton={false}
                  render={<Link href={loginHref(pathname)} />}
                >
                  Đăng nhập
                </Button>
                <Button nativeButton={false} render={<Link href={registerHref(pathname)} />}>
                  Đăng ký
                </Button>
              </div>
            )}
            <button
              type="button"
              aria-label="Mở menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
              className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
            >
              <Menu className="size-5" aria-hidden />
            </button>
          </div>
        </Container>
      </header>
      <SiteHeaderSheet
        open={menuOpen}
        onOpenChange={setMenuOpen}
        items={NAV_ITEMS}
        pathname={pathname}
      />
    </>
  );
}
