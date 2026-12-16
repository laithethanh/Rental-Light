import { categoryLabel, tierLabel } from "@repo/formatters";
import type { ListingPackage } from "@repo/types";
import Decimal from "decimal.js";
import { Check, Clock3, Rocket, Sparkles } from "lucide-react";
import { cn } from "../../lib/cn";
import { formatVnd } from "../../lib/format";

export type PackageMode = "new" | "renew" | "boost";

export interface PackageCardProps {
  pkg: ListingPackage;
  vatPercent: string;
  mode?: PackageMode | "catalog";
  selected?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
}

export const packageTotalWithVat = (
  price: string,
  vatPercent: string,
): { base: string; vat: string; total: string } => {
  try {
    const base = new Decimal(price);
    const vat = base.mul(new Decimal(vatPercent).div(100));
    return {
      base: base.toFixed(2),
      vat: vat.toFixed(2),
      total: base.plus(vat).toFixed(2),
    };
  } catch {
    return { base: "0.00", vat: "0.00", total: "0.00" };
  }
};

export const packagePriceOf = (
  pkg: ListingPackage,
  mode: PackageMode | "catalog",
): string => {
  if (mode === "boost") return pkg.boostPrice?.price ?? "0";
  return pkg.price;
};

export const packageDurationOf = (
  pkg: ListingPackage,
  mode: PackageMode | "catalog",
): number => {
  if (mode === "boost") return pkg.boostPrice?.durationDays ?? 7;
  return pkg.durationDays;
};

export function PackageCard({
  pkg,
  vatPercent,
  mode = "catalog",
  selected = false,
  disabled = false,
  onSelect,
}: PackageCardProps) {
  const price = packagePriceOf(pkg, mode);
  const duration = packageDurationOf(pkg, mode);
  const amounts = packageTotalWithVat(price, vatPercent);
  const isBoost = mode === "boost";

  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-sm font-semibold text-foreground">{pkg.name}</h3>
            {pkg.tier === "vip" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-status-yellow-bg px-2 py-0.5 text-[10px] font-semibold text-status-yellow-fg">
                <Sparkles className="size-3" strokeWidth={2} aria-hidden />
                VIP
              </span>
            ) : null}
            {isBoost ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                <Rocket className="size-3" strokeWidth={2} aria-hidden />
                Đẩy tin
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{pkg.code}</p>
        </div>
        {selected ? (
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-3.5" strokeWidth={2.4} aria-hidden />
          </span>
        ) : null}
      </div>

      <div className="mt-3">
        <p className="text-lg font-bold text-foreground">
          {formatVnd(amounts.total)}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {formatVnd(amounts.base)} + VAT {vatPercent}% ({formatVnd(amounts.vat)})
        </p>
      </div>

      <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
        <li className="flex items-start gap-1.5">
          <Clock3 className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} aria-hidden />
          {isBoost
            ? `Đẩy tin ${duration} ngày`
            : `Hiển thị ${duration} ngày`}
        </li>
        <li className="flex items-start gap-1.5">
          <Sparkles className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} aria-hidden />
          {pkg.tier === "vip"
            ? "Ưu tiên hiển thị, gắn nhãn VIP"
            : "Hiển thị theo thứ tự thông thường"}
        </li>
        {!isBoost && pkg.boostPrice !== null ? (
          <li className="flex items-start gap-1.5">
            <Rocket className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} aria-hidden />
            Có thể đẩy tin {pkg.boostPrice.durationDays} ngày ·{" "}
            {formatVnd(
              packageTotalWithVat(pkg.boostPrice.price, vatPercent).total,
            )}{" "}
            (đã gồm VAT)
          </li>
        ) : null}
      </ul>

      {mode === "catalog" ? (
        <p className="mt-3 text-[11px] text-muted-foreground">
          Gói {tierLabel(pkg.tier)} ·{" "}
          {pkg.category === null ? "Mọi loại hình" : categoryLabel(pkg.category)}{" "}
          · Mua gói gắn với từng tin đăng
        </p>
      ) : null}
    </>
  );

  const className = cn(
    "rounded-2xl border p-4 text-left transition-all",
    selected
      ? "border-primary bg-primary/[0.04] shadow-sm ring-1 ring-primary/30"
      : "border-border bg-card",
  );

  if (onSelect === undefined) {
    return <article className={className}>{content}</article>;
  }

  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        className,
        "w-full outline-none hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
      )}
    >
      {content}
    </button>
  );
}
