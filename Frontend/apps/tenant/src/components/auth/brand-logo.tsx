import { BRAND_TAGLINE, BrandMark } from "@repo/ui/brand";
import { cn } from "@/lib/utils";

export function BrandLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandMark className="size-10" />
      <span className="flex flex-col leading-none">
        <span className="text-lg font-extrabold tracking-tight text-foreground">
          Rental <span className="text-primary">Light</span>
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
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandMark className="size-11" />
      <span className="flex flex-col leading-none text-white">
        <span className="text-lg font-extrabold tracking-tight">
          Rental <span className="text-sky-300">Light</span>
        </span>
        <span className="mt-1 text-[11px] font-medium tracking-wide text-white/60">
          {BRAND_TAGLINE}
        </span>
      </span>
    </div>
  );
}
