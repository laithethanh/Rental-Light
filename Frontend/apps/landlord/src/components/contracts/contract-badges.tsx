import type {
  AssetConditionStatus,
  HandoverType,
  ResidenceStatus,
} from "@repo/types";
import { cn } from "../../lib/cn";

export const RESIDENCE_META: Record<
  ResidenceStatus,
  { label: string; className: string }
> = {
  not_registered: {
    label: "Chưa đăng ký tạm trú",
    className: "bg-status-gray-bg text-status-gray-fg",
  },
  registered: {
    label: "Đã đăng ký tạm trú",
    className: "bg-status-green-bg text-status-green-fg",
  },
  expired: {
    label: "Tạm trú hết hạn",
    className: "bg-status-red-bg text-status-red-fg",
  },
};

export const HANDOVER_TYPE_LABEL: Record<HandoverType, string> = {
  move_in: "Bàn giao nhận phòng",
  move_out: "Bàn giao trả phòng",
};

export const HANDOVER_CONDITION_META: Record<
  AssetConditionStatus,
  { label: string; className: string }
> = {
  good: {
    label: "Tốt",
    className: "bg-status-green-bg text-status-green-fg",
  },
  damaged: {
    label: "Hư hỏng",
    className: "bg-status-red-bg text-status-red-fg",
  },
  needs_repair: {
    label: "Cần sửa",
    className: "bg-status-yellow-bg text-status-yellow-fg",
  },
  missing: {
    label: "Mất",
    className: "bg-status-gray-bg text-status-gray-fg",
  },
};

export function ResidenceBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const meta =
    RESIDENCE_META[status as ResidenceStatus] ?? RESIDENCE_META.not_registered;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        meta.className,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}

export function ConditionBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const meta =
    HANDOVER_CONDITION_META[status as AssetConditionStatus] ??
    HANDOVER_CONDITION_META.good;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        meta.className,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}
