import { House } from "lucide-react";
import { cn } from "../../lib/cn";

interface BrandProps {
  className?: string;
  tone?: "light" | "default";
  subtitle?: string;
}

export function AuthBrand({
  className,
  tone = "default",
  subtitle = "Cổng chủ trọ",
}: BrandProps) {
  const light = tone === "light";

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "relative inline-flex size-10 items-center justify-center rounded-xl ring-1",
          light
            ? "bg-white/10 text-white ring-white/20 backdrop-blur"
            : "bg-gradient-to-br from-[#2f6bf0] to-[#1e3a8a] text-white shadow-lg shadow-primary/25 ring-white/20",
        )}
      >
        <House className="size-5" strokeWidth={2.2} aria-hidden />
        <span
          className={cn(
            "absolute -top-0.5 -right-0.5 size-2 rounded-full bg-emerald-400 ring-2",
            light ? "ring-[#0a1329]" : "ring-card",
          )}
        />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "text-lg font-extrabold tracking-tight",
            light ? "text-white" : "text-foreground",
          )}
        >
          Trọ Tốt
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
    </div>
  );
}
