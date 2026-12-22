import { BRAND_TAGLINE, BrandEmblem } from "@repo/ui/brand";
import { useBrandIdentity } from "@repo/ui/public-settings";
import { cn } from "../../lib/cn";

interface AdminBrandProps {
  className?: string;
  tone?: "light" | "default";
  subtitle?: string;
}

export function AdminBrand({
  className,
  tone = "default",
  subtitle = "Trung tâm điều hành",
}: AdminBrandProps) {
  const light = tone === "light";
  const { appName, lead, accent, logoUrl } = useBrandIdentity();

  return (
    <div
      className={cn("flex items-center gap-2.5", className)}
      aria-label={appName}
    >
      <BrandEmblem logoUrl={logoUrl} className="size-10 shrink-0" />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "text-lg font-extrabold tracking-tight",
            light ? "text-white" : "text-foreground",
          )}
        >
          {lead !== "" && `${lead} `}
          <span className={light ? "text-sky-300" : "text-primary"}>
            {accent}
          </span>
        </span>
        <span
          className={cn(
            "mt-1 text-[11px] font-medium tracking-wide",
            light ? "text-white/60" : "text-muted-foreground",
          )}
        >
          {subtitle}
        </span>
      </span>
      <span className="sr-only">{BRAND_TAGLINE}</span>
    </div>
  );
}
