"use client";

import { usePublicSettings } from "@repo/ui/public-settings";
import Link from "next/link";
import { ExternalLink, Mail, Phone } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { Container } from "@/components/layout/container";

const GROUPS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Khám phá",
    links: [
      { label: "Tìm phòng", href: "/tin-dang" },
      { label: "Về chúng tôi", href: "/ve-chung-toi" },
      { label: "Liên hệ", href: "/lien-he" },
    ],
  },
  {
    title: "Hỗ trợ",
    links: [
      { label: "Trợ giúp", href: "/tro-giup" },
      { label: "Điều khoản", href: "/dieu-khoan" },
      { label: "Chính sách bảo mật", href: "/chinh-sach-bao-mat" },
    ],
  },
];

export function SiteFooter() {
  const { settings } = usePublicSettings();

  return (
    <footer className="mt-[var(--section-y)] border-t border-border bg-surface-sunken">
      <Container as="div" className="py-12 lg:py-16">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-1">
            <Brand showTagline />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              Nền tảng thuê nhà dành cho người thuê: tìm phòng, ký hợp đồng và
              thanh toán minh bạch.
            </p>
          </div>

          {GROUPS.map((group) => (
            <div key={group.title}>
              <h2 className="text-sm font-semibold text-foreground">{group.title}</h2>
              <ul className="mt-4 space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <h2 className="text-sm font-semibold text-foreground">Kết nối</h2>
            <ul className="mt-4 space-y-2.5">
              {settings.supportEmail !== null && (
                <li>
                  <a
                    href={`mailto:${settings.supportEmail}`}
                    className="inline-flex items-center gap-2 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Mail className="size-4" aria-hidden />
                    {settings.supportEmail}
                  </a>
                </li>
              )}
              {settings.supportPhone !== null && (
                <li>
                  <a
                    href={`tel:${settings.supportPhone.replace(/[^\d+]/g, "")}`}
                    className="inline-flex items-center gap-2 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Phone className="size-4" aria-hidden />
                    {settings.supportPhone}
                  </a>
                </li>
              )}
              <li>
                <a
                  href="https://facebook.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ExternalLink className="size-4" aria-hidden />
                  Facebook
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 {settings.appName}. Made in Vietnam.</p>
          <p>Giá và thông tin hiển thị chỉ mang tính tham khảo.</p>
        </div>
      </Container>
    </footer>
  );
}
