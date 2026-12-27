"use client";

import Link from "next/link";
import { Brand } from "@/components/layout/brand";
import { Container } from "@/components/layout/container";
import { ListingCtaLinks } from "@/components/layout/listing-cta-links";
import { NotificationBell } from "@/components/layout/notification-bell";
import { UserMenu } from "@/components/layout/user-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { useSession } from "@/hooks/use-session";

const givenNameOf = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/);

  return parts[parts.length - 1] ?? "";
};

export function PortalHeader() {
  const { user } = useSession();

  return (
    <header className="sticky top-0 z-header border-b border-border/70 bg-surface/85 shadow-header backdrop-blur supports-[backdrop-filter]:bg-surface/70">
      <Container className="flex h-16 items-center gap-3">
        <Brand size="compact" />
        {user !== null && (
          <p className="hidden text-sm text-muted-foreground sm:block">
            Xin chào,{" "}
            <Link
              href="/tai-khoan"
              className="font-medium text-foreground hover:text-primary"
            >
              {givenNameOf(user.fullName)}
            </Link>
          </p>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ListingCtaLinks />
          <NotificationBell />
          <div className="hidden sm:flex">
            <ThemeToggle />
          </div>
          <UserMenu />
        </div>
      </Container>
    </header>
  );
}
