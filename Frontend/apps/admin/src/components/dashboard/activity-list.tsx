import type { AdminActivityLog } from "@repo/types";
import { DateTimeText, Skeleton } from "@repo/ui";
import {
  ArrowUpRight,
  Building2,
  Flag,
  LayoutList,
  ReceiptText,
  ScrollText,
  Star,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";

const ACCOUNT_PREFIXES = [
  "account.",
  "user.",
  "role.",
  "landlord.",
  "kyc.",
  "auth.",
];

const FINANCE_PREFIXES = [
  "payment.",
  "refund.",
  "bill.",
  "contract.",
  "deposit.",
  "settlement.",
  "payout.",
  "invoice.",
  "subscription.",
];

const getActionIcon = (actionType: string): LucideIcon => {
  const normalized = actionType.toLowerCase();

  if (normalized.startsWith("house.")) return Building2;
  if (normalized.startsWith("listing.")) return LayoutList;
  if (normalized.startsWith("report.")) return Flag;
  if (normalized.startsWith("review.")) return Star;
  if (ACCOUNT_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return UserCheck;
  }
  if (FINANCE_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return ReceiptText;
  }

  return ScrollText;
};

const getEntityLink = (log: AdminActivityLog): string | null => {
  if (log.entityId === null) return null;

  switch (log.entityType) {
    case "house":
      return `/houses/${log.entityId}`;
    case "listing":
      return `/listings/${log.entityId}`;
    case "user":
      return `/users/${log.entityId}`;
    case "report":
      return `/reports/${log.entityId}`;
    default:
      return null;
  }
};

export interface ActivityListProps {
  logs: readonly AdminActivityLog[];
  loading?: boolean;
}

export function ActivityList({ logs, loading = false }: ActivityListProps) {
  if (loading) {
    return (
      <div role="status" aria-label="Đang tải hoạt động gần đây">
        <ActivitySkeletonRows count={3} />
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/60 px-4 py-6 text-center text-sm text-muted-foreground">
        Chưa có hoạt động nào được ghi nhận.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-card">
      {logs.map((log) => {
        const Icon = getActionIcon(log.actionType);
        const link = getEntityLink(log);
        const description = log.description ?? log.actionType;
        const actor = log.user?.fullName ?? "Hệ thống";
        const rowClass = "flex min-w-0 items-center gap-3 px-4 py-3";
        const content = (
          <>
            <span
              className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-4"
              aria-hidden="true"
            >
              <Icon strokeWidth={1.8} />
            </span>
            <span className="min-w-0 flex-1">
              <span
                className="block truncate text-sm font-medium text-foreground"
                title={description}
              >
                {description}
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                <span className="max-w-full truncate">{actor}</span>
                <span aria-hidden="true">·</span>
                <DateTimeText value={log.createdAt} mode="relative" />
              </span>
            </span>
            {link !== null ? (
              <ArrowUpRight
                className="size-4 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-primary"
                strokeWidth={1.9}
                aria-hidden="true"
              />
            ) : null}
          </>
        );

        return (
          <li key={log.id} className="min-w-0">
            {link !== null ? (
              <Link
                to={link}
                className={cn(
                  rowClass,
                  "group transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                )}
              >
                {content}
              </Link>
            ) : (
              <div className={rowClass}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ActivitySkeletonRows({ count = 3 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-xl border border-border bg-card shadow-card"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className={cn(
            "flex items-center gap-3 px-4 py-3.5",
            index > 0 && "border-t border-border",
          )}
        >
          <Skeleton rounded="lg" className="size-8 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3 max-w-72" />
            <Skeleton className="h-3 w-32 max-w-full" />
          </div>
          <Skeleton className="h-3.5 w-14 shrink-0" />
        </div>
      ))}
    </div>
  );
}
