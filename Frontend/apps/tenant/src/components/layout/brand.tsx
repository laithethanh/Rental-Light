"use client";

import {
  BRAND_TAGLINE,
  BrandEmblem,
  splitBrandName,
} from "@repo/ui/brand";
import { usePublicSettings } from "@repo/ui/public-settings";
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
  const { settings } = usePublicSettings();
  const { lead, accent } = splitBrandName(settings.appName);

  return (
    <Link
      href={href}
      aria-label={`${settings.appName} — về trang chủ`}
      className={cn(
        "group inline-flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <BrandEmblem
        logoUrl={settings.logoUrl}
        className={cn(
          "shrink-0 transition-transform duration-200 ease-out-expo group-hover:-translate-y-0.5",
          size === "compact" ? "size-9" : "size-10",
        )}
      />
      <span className="flex min-w-0 flex-col leading-none">
        <span
          className={cn(
            "truncate font-extrabold tracking-tight text-foreground",
            size === "compact" ? "text-base" : "text-lg",
          )}
        >
          {lead !== "" && `${lead} `}
          <span className="text-primary">{accent}</span>
        </span>
        {showTagline && (
          <span className="mt-1 truncate text-[11px] font-medium text-muted-foreground">
            {BRAND_TAGLINE}
          </span>
        )}
      </span>
    </Link>
  );
}
