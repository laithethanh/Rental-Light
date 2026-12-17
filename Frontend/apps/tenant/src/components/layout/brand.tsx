import { BRAND_NAME, BRAND_TAGLINE, BrandMark } from "@repo/ui/brand";
import Link from "next/link";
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
      aria-label={`${BRAND_NAME} — về trang chủ`}
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <BrandMark
        className={cn(
          "shrink-0 transition-transform duration-200 ease-out-expo group-hover:-translate-y-0.5",
          size === "compact" ? "size-9" : "size-10",
        )}
      />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-extrabold tracking-tight text-foreground",
            size === "compact" ? "text-base" : "text-lg",
          )}
        >
          Rental <span className="text-primary">Light</span>
        </span>
        {showTagline && (
          <span className="mt-1 text-[11px] font-medium text-muted-foreground">
            {BRAND_TAGLINE}
          </span>
        )}
      </span>
    </Link>
  );
}
