"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronDown, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";

const TABS = [
  { label: "Tổng quan", href: "/tai-khoan" },
  { label: "Tin đã lưu", href: "/tai-khoan/yeu-thich" },
  { label: "Tin của tôi", href: "/tai-khoan/tin-dang" },
  { label: "Yêu cầu thuê", href: "/tai-khoan/yeu-cau-thue" },
  { label: "Cọc", href: "/tai-khoan/coc" },
  { label: "Hợp đồng", href: "/tai-khoan/hop-dong" },
  { label: "Đánh giá", href: "/tai-khoan/danh-gia" },
  { label: "Trả phòng", href: "/tai-khoan/tra-phong" },
  { label: "Hóa đơn", href: "/tai-khoan/hoa-don" },
  { label: "Lịch sử thanh toán", href: "/tai-khoan/thanh-toan" },
  { label: "Sự cố", href: "/tai-khoan/su-co" },
  { label: "Thông báo", href: "/tai-khoan/thong-bao" },
  { label: "Cài đặt", href: "/tai-khoan/cai-dat" },
];

const isActive = (pathname: string, href: string): boolean =>
  href === "/tai-khoan"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);

export function PortalTabNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const current = TABS.find((tab) => isActive(pathname, tab.href));

  return (
    <>
      <nav
        aria-label="Mục tài khoản"
        className="hidden border-b border-border bg-surface-raised md:block"
      >
        <div className="mx-auto w-full max-w-[1280px] px-6 lg:px-8">
          <ul className="flex flex-wrap items-center gap-1 py-2">
            {TABS.map((tab) => {
              const active = isActive(pathname, tab.href);

              return (
                <li key={tab.href}>
                  <Link
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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

      <div className="border-b border-border bg-surface-raised md:hidden">
        <div className="mx-auto w-full max-w-[1280px] px-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
            className="flex w-full items-center justify-between gap-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="text-sm font-semibold text-foreground">
              Mục tài khoản
            </span>
            <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground">
              <span className="truncate">{current?.label ?? "Chọn mục"}</span>
              <ChevronDown className="size-4 shrink-0" aria-hidden />
            </span>
          </button>
        </div>
      </div>

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-dialog bg-surface-overlay backdrop-blur-sm md:hidden" />
          <Dialog.Popup className="fixed inset-x-0 bottom-0 z-dialog max-h-[80dvh] overflow-y-auto rounded-t-2xl border border-border bg-surface-raised p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-pop outline-none md:hidden">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-h3 font-bold text-foreground">
                  Mục tài khoản
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                  Chọn mục bạn muốn truy cập.
                </Dialog.Description>
              </div>
              <Dialog.Close
                aria-label="Đóng"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden />
              </Dialog.Close>
            </div>

            <ul className="grid grid-cols-2 gap-2">
              {TABS.map((tab) => {
                const active = isActive(pathname, tab.href);

                return (
                  <li key={tab.href}>
                    <Link
                      href={tab.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "bg-secondary text-secondary-foreground"
                          : "bg-surface-sunken text-foreground hover:bg-muted",
                      )}
                    >
                      {tab.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
