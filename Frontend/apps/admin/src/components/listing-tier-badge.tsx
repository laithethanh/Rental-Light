import { tierLabel } from "@repo/formatters";
import { cn } from "@repo/ui";

export interface ListingTierBadgeProps {
  tier: string;
  className?: string;
}

export function ListingTierBadge({ tier, className }: ListingTierBadgeProps) {
  const isVip = tier === "vip";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        isVip
          ? "bg-status-indigo-bg text-status-indigo-fg"
          : "bg-status-gray-bg text-status-gray-fg",
        className,
      )}
    >
      {isVip ? tierLabel("vip") : tierLabel("normal")}
    </span>
  );
}
