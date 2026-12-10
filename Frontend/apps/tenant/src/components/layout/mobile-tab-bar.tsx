"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ReceiptText, UserRound, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { label: "Tổng quan", href: "/tai-khoan", icon: Home, exact: true },
  { label: "Hóa đơn", href: "/tai-khoan/hoa-don", icon: ReceiptText },
  { label: "Sự cố", href: "/tai-khoan/su-co", icon: Wrench },
  { label: "Tài khoản", href: "/tai-khoan/cai-dat", icon: UserRound },
];

export function MobileTabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Điều hướng nhanh"
      className="fixed inset-x-0 bottom-0 z-header border-t border-border bg-surface-raised pb-safe md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {ITEMS.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
