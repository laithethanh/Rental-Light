import { House } from "lucide-react";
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
      <span className="relative inline-flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563eb] to-[#1e3a8a] text-white shadow-lg shadow-primary/30 ring-1 ring-white/20">
        <House className="size-5" strokeWidth={2.25} />
        <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-emerald-400 ring-2 ring-background" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-lg font-extrabold tracking-tight">
          Nhà<span className="text-primary">Trọ</span>
        </span>
        {!compact && (
          <span className="mt-1 text-[11px] font-medium tracking-wide text-muted-foreground">
            Nền tảng thuê trọ
          </span>
        )}
      </span>
    </div>
  );
}

export function BrandLogoLight({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="relative inline-flex size-11 items-center justify-center rounded-xl bg-white/10 text-white ring-1 ring-white/25 backdrop-blur">
        <House className="size-5" strokeWidth={2.25} />
        <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-emerald-400 ring-2 ring-[#0b1220]" />
      </span>
      <span className="flex flex-col leading-none text-white">
        <span className="text-lg font-extrabold tracking-tight">
          Nhà<span className="text-sky-300">Trọ</span>
        </span>
        <span className="mt-1 text-[11px] font-medium tracking-wide text-white/55">
          Nền tảng thuê trọ
        </span>
      </span>
    </div>
  );
}
