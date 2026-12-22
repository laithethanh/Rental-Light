"use client";

import {
  BRAND_TAGLINE,
  BrandEmblem,
  splitBrandName,
} from "@repo/ui/brand";
import { usePublicSettings } from "@repo/ui/public-settings";
import { cn } from "@/lib/utils";

export function BrandLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { settings } = usePublicSettings();
  const { lead, accent } = splitBrandName(settings.appName);

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandEmblem logoUrl={settings.logoUrl} className="size-10" />
      <span className="flex flex-col leading-none">
        <span className="text-lg font-extrabold tracking-tight text-foreground">
          {lead !== "" && `${lead} `}
          <span className="text-primary">{accent}</span>
        </span>
        {!compact && (
          <span className="mt-1 text-[11px] font-medium tracking-wide text-muted-foreground">
            {BRAND_TAGLINE}
          </span>
        )}
      </span>
    </div>
  );
}

export function BrandLogoLight({ className }: { className?: string }) {
  const { settings } = usePublicSettings();
  const { lead, accent } = splitBrandName(settings.appName);

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandEmblem logoUrl={settings.logoUrl} className="size-11" />
      <span className="flex flex-col leading-none text-white">
        <span className="text-lg font-extrabold tracking-tight">
          {lead !== "" && `${lead} `}
          <span className="text-sky-300">{accent}</span>
        </span>
        <span className="mt-1 text-[11px] font-medium tracking-wide text-white/60">
          {BRAND_TAGLINE}
        </span>
      </span>
    </div>
  );
}
