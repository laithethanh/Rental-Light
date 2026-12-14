"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { label: "Tổng quan", href: "/tai-khoan" },
  { label: "Yêu thích", href: "/tai-khoan/yeu-thich" },
  { label: "Tin của tôi", href: "/tai-khoan/tin-dang" },
  { label: "Yêu cầu thuê", href: "/tai-khoan/yeu-cau-thue" },
  { label: "Cọc", href: "/tai-khoan/coc" },
  { label: "Hợp đồng", href: "/tai-khoan/hop-dong" },
  { label: "Hóa đơn", href: "/tai-khoan/hoa-don" },
  { label: "Sự cố", href: "/tai-khoan/su-co" },
  { label: "Cài đặt", href: "/tai-khoan/cai-dat" },
];

const isActive = (pathname: string, href: string): boolean =>
  href === "/tai-khoan"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);

export function PortalTabNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mục tài khoản"
      className="hidden border-b border-border bg-surface-raised md:block"
    >
      <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <ul className="no-scrollbar flex items-center gap-1 overflow-x-auto py-2">
          {TABS.map((tab) => {
            const active = isActive(pathname, tab.href);

            return (
              <li key={tab.href} className="shrink-0">
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-secondary text-secondary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
