"use client";

import { ChevronDown, LogIn, Menu, UserPlus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Brand } from "@/components/layout/brand";
import { Container } from "@/components/layout/container";
import { ListingCtaLinks } from "@/components/layout/listing-cta-links";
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
import { getCategoryIcon } from "@/lib/listing-category-icons";
import { LISTING_CATEGORY_META } from "@/lib/listing-categories";
import { cn } from "@/lib/utils";

const NAV_ITEMS: NavItem[] = [
  { label: "Tìm phòng", href: "/tin-dang" },
  { label: "Về chúng tôi", href: "/ve-chung-toi" },
  { label: "Liên hệ", href: "/lien-he" },
];

function FindRoomMenu({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const active = pathname === "/tin-dang" || pathname.startsWith("/tin-dang/");

  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
        }
      }}
    >
      <Link
        href="/tin-dang"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-current={active ? "page" : undefined}
        onClick={() => setOpen(false)}
        className={cn(
          "relative inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        Tìm phòng
        <ChevronDown
          className={cn(
            "size-3.5 transition-transform duration-200",
            open && "rotate-180",
          )}
          aria-hidden
        />
        {active && (
          <span className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-primary" />
        )}
      </Link>

      <div
        className={cn(
          "absolute left-0 top-full z-dropdown w-64 pt-2 transition-opacity duration-150",
          open ? "visible opacity-100" : "invisible opacity-0",
        )}
      >
        <ul
          role="menu"
          aria-label="Loại hình cho thuê"
          className="overflow-hidden rounded-xl border border-border bg-popover p-1.5 shadow-pop"
        >
          {LISTING_CATEGORY_META.map((category) => {
            const Icon = getCategoryIcon(category.value);

            return (
              <li key={category.value} role="none">
                <Link
                  role="menuitem"
                  href={`/tin-dang?category=${category.value}`}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                >
                  <Icon className="size-4 text-muted-foreground" aria-hidden />
                  {category.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const { status } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-header border-b border-border/70 bg-surface/85 shadow-header backdrop-blur supports-[backdrop-filter]:bg-surface/70">
        <Container className="flex h-16 items-center gap-4 lg:h-[72px]">
          <Brand showTagline className="min-w-0" />

          <nav aria-label="Chính" className="ml-4 hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => {
              if (item.href === "/tin-dang") {
                return <FindRoomMenu key={item.href} pathname={pathname} />;
              }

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

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <ListingCtaLinks />
            {status === "authenticated" && <NotificationBell />}
            <div className="hidden sm:flex">
              <ThemeToggle />
            </div>
            {status === "authenticated" ? (
              <div className="hidden sm:flex">
                <UserMenu />
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Button
                  variant="ghost"
                  nativeButton={false}
                  render={<Link href={loginHref(pathname)} />}
                >
                  <LogIn className="size-4" aria-hidden />
                  Đăng nhập
                </Button>
                <Button nativeButton={false} render={<Link href={registerHref(pathname)} />}>
                  <UserPlus className="size-4" aria-hidden />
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
