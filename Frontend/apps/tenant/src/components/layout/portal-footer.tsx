"use client";

import { usePublicSettings } from "@repo/ui/public-settings";
import Link from "next/link";
import { Container } from "@/components/layout/container";

const LINKS = [
  { label: "Tìm phòng", href: "/tin-dang" },
  { label: "Điều khoản", href: "/dieu-khoan" },
  { label: "Bảo mật", href: "/chinh-sach-bao-mat" },
];

export function PortalFooter() {
  const { settings } = usePublicSettings();

  return (
    <footer className="border-t border-border bg-surface-sunken">
      <Container className="flex flex-col gap-3 pb-24 pt-6 text-xs text-muted-foreground md:pb-6 sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 {settings.appName}. Thuê nhà nhẹ nhàng.</p>
        <nav
          aria-label="Liên kết chân trang"
          className="flex flex-wrap items-center gap-x-4 gap-y-2"
        >
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </Container>
    </footer>
  );
}
