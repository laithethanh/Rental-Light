"use client";

import type { LucideIcon } from "lucide-react";
import { LogOut, Phone, ReceiptText, Wrench } from "lucide-react";
import Link from "next/link";
import { formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useActiveContract } from "./queries";

interface Shortcut {
  label: string;
  hint: string;
  href: string;
  icon: LucideIcon;
  external?: boolean;
}

const tileClass =
  "group flex min-h-24 flex-col justify-between gap-4 rounded-2xl border border-border bg-surface-raised p-4 text-left shadow-card transition-all duration-200 ease-out-expo hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function TileInner({ shortcut }: { shortcut: Shortcut }) {
  const Icon = shortcut.icon;

  return (
    <>
      <span className="inline-flex size-10 items-center justify-center rounded-xl bg-secondary text-secondary-foreground transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-foreground">
          {shortcut.label}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {shortcut.hint}
        </span>
      </span>
    </>
  );
}

function telHref(phone: string | null | undefined): string | null {
  if (typeof phone !== "string") {
    return null;
  }

  const normalized = phone.replace(/[^\d+]/g, "");

  return normalized === "" ? null : `tel:${normalized}`;
}

export function Shortcuts() {
  const contract = useActiveContract();
  const phone = contract.data?.landlord.phone ?? null;
  const callHref = telHref(phone);

  const shortcuts: Shortcut[] = [
    {
      label: "Báo sự cố",
      hint: "Gửi yêu cầu sửa chữa",
      href: "/tai-khoan/su-co",
      icon: Wrench,
    },
    {
      label: "Yêu cầu trả phòng",
      hint: "Báo trước khi dọn đi",
      href: "/tai-khoan/tra-phong",
      icon: LogOut,
    },
    {
      label: "Xem hóa đơn",
      hint: "Kiểm tra và thanh toán",
      href: "/tai-khoan/hoa-don",
      icon: ReceiptText,
    },
  ];

  if (callHref !== null) {
    shortcuts.push({
      label: "Liên hệ chủ nhà",
      hint: formatPhone(phone),
      href: callHref,
      icon: Phone,
      external: true,
    });
  }

  const columnsClass =
    shortcuts.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3";

  return (
    <section aria-labelledby="shortcuts-title" className="space-y-3">
      <h2 id="shortcuts-title" className="text-h2 font-bold text-foreground">
        Lối tắt
      </h2>
      <div className={cn("grid grid-cols-2 gap-3 sm:gap-4", columnsClass)}>
        {shortcuts.map((shortcut) =>
          shortcut.external === true ? (
            <a key={shortcut.label} href={shortcut.href} className={tileClass}>
              <TileInner shortcut={shortcut} />
            </a>
          ) : (
            <Link key={shortcut.label} href={shortcut.href} className={tileClass}>
              <TileInner shortcut={shortcut} />
            </Link>
          ),
        )}
      </div>
    </section>
  );
}
