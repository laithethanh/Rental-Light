import { CirclePlus, Tags } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function ListingCtaLinks({ className }: { className?: string }) {
  return (
    <div className={cn("hidden items-center gap-2 sm:flex", className)}>
      <Link
        href="/dang-tin"
        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
      >
        <CirclePlus className="size-4" aria-hidden />
        Đăng tin
      </Link>
      <Link
        href="/bang-gia"
        className="hidden items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 md:inline-flex"
      >
        <Tags className="size-4" aria-hidden />
        Bảng giá
      </Link>
    </div>
  );
}
