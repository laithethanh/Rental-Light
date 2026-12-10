import Link from "next/link";
import { Home } from "lucide-react";
import { cn } from "@/lib/utils";

interface BrandProps {
  className?: string;
  href?: string;
  showTagline?: boolean;
  size?: "default" | "compact";
}

export function Brand({
  className,
  href = "/",
  showTagline = false,
  size = "default",
}: BrandProps) {
  return (
    <Link
      href={href}
      aria-label="NhàTrọ — về trang chủ"
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-card transition-transform duration-200 ease-out-expo group-hover:-translate-y-0.5",
          size === "compact" ? "size-8" : "size-9",
        )}
      >
        <Home className={size === "compact" ? "size-4" : "size-5"} aria-hidden />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-extrabold tracking-tight text-foreground",
            size === "compact" ? "text-base" : "text-lg",
          )}
        >
          NhàTrọ
        </span>
        {showTagline && (
          <span className="mt-1 text-[11px] font-medium text-muted-foreground">
            Thuê trọ nhẹ nhàng
          </span>
        )}
      </span>
    </Link>
  );
}
