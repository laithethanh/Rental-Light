"use client";

import {
  ArrowRight,
  CalendarClock,
  Images,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  MAINTENANCE_PRIORITIES,
  MAINTENANCE_STATUSES,
  type MaintenancePriority,
  type MaintenanceRequest,
  type MaintenanceStatus,
} from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { EmptyState } from "@/components/data/empty-state";
import { LoadMore } from "@/components/data/load-more";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { StatusBadge } from "@/components/data/status-badge";
import { Alert } from "@/components/feedback/alert";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { formatDateTime, getStatusMeta } from "@/lib/format";
import { PRIORITY_OPTIONS } from "./labels";
import { useMaintenanceList } from "./queries";

const STATUS_OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  ...MAINTENANCE_STATUSES.map((status) => ({
    value: status,
    label: getStatusMeta("maintenance", status).label,
  })),
];

const PRIORITY_FILTER_OPTIONS = [
  { value: "", label: "Tất cả ưu tiên" },
  ...PRIORITY_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
  })),
];

const toStatus = (value: string): MaintenanceStatus | undefined =>
  value === ""
    ? undefined
    : (MAINTENANCE_STATUSES as readonly string[]).includes(value)
      ? (value as MaintenanceStatus)
      : undefined;

const toPriority = (value: string): MaintenancePriority | undefined =>
  value === ""
    ? undefined
    : (MAINTENANCE_PRIORITIES as readonly string[]).includes(value)
      ? (value as MaintenancePriority)
      : undefined;

export function MaintenanceListPage() {
  const [statusValue, setStatusValue] = useState("");
  const [priorityValue, setPriorityValue] = useState("");
  const status = toStatus(statusValue);
  const priority = toPriority(priorityValue);
  const query = useMaintenanceList(status, priority);

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.data) ?? [],
    [query.data],
  );

  const hasFilters = status !== undefined || priority !== undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sự cố"
        description="Báo hỏng hóc, sự cố trong phòng và theo dõi tiến độ xử lý cùng chủ nhà."
        actions={
          <Button
            nativeButton={false}
            render={<Link href="/tai-khoan/su-co/moi" />}
            size="lg"
            className="gap-1.5"
          >
            <Plus className="size-4" aria-hidden />
            Báo sự cố
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {query.data === undefined
            ? "Đang tải…"
            : `${items.length}${query.hasNextPage ? "+" : ""} sự cố`}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <div>
            <label htmlFor="maintenance-status" className="sr-only">
              Lọc sự cố theo trạng thái
            </label>
            <select
              id="maintenance-status"
              value={statusValue}
              onChange={(event) => setStatusValue(event.target.value)}
              className="h-9 rounded-lg border border-border bg-surface-raised px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="maintenance-priority" className="sr-only">
              Lọc sự cố theo mức ưu tiên
            </label>
            <select
              id="maintenance-priority"
              value={priorityValue}
              onChange={(event) => setPriorityValue(event.target.value)}
              className="h-9 rounded-lg border border-border bg-surface-raised px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {PRIORITY_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {query.isPending ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 3 }).map((_, index) => (
            <SkeletonCard key={index} variant="row" />
          ))}
        </div>
      ) : query.isError ? (
        <Alert variant="destructive" title="Không tải được danh sách sự cố">
          <p>{getApiErrorMessage(query.error)}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              void query.refetch();
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </Button>
        </Alert>
      ) : items.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={<Wrench className="size-6" aria-hidden />}
            title="Không có sự cố phù hợp"
            description="Thử bỏ bộ lọc trạng thái hoặc mức ưu tiên để xem tất cả sự cố."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setStatusValue("");
                  setPriorityValue("");
                }}
              >
                Xoá bộ lọc
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<Wrench className="size-6" aria-hidden />}
            title="Chưa có sự cố nào"
            description="Khi phòng gặp hỏng hóc, bạn có thể gửi yêu cầu kèm ảnh để chủ nhà xử lý nhanh hơn."
            action={
              <Button
                nativeButton={false}
                render={<Link href="/tai-khoan/su-co/moi" />}
                className="gap-1.5"
              >
                <Plus className="size-4" aria-hidden />
                Báo sự cố
              </Button>
            }
          />
        )
      ) : (
        <div className="space-y-4">
          <ul className="space-y-3">
            {items.map((request) => (
              <MaintenanceCard key={request.id} request={request} />
            ))}
          </ul>

          <LoadMore
            hasMore={query.hasNextPage}
            loading={query.isFetchingNextPage}
            onLoadMore={() => {
              void query.fetchNextPage();
            }}
          />
        </div>
      )}
    </div>
  );
}

function MaintenanceCard({ request }: { request: MaintenanceRequest }) {
  return (
    <li>
      <article className="rounded-2xl border border-border bg-surface-raised p-4 shadow-card transition-shadow hover:shadow-pop sm:p-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <Wrench className="size-5" aria-hidden />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-foreground">
                {request.title}
              </h2>
              <StatusBadge domain="maintenance" status={request.status} withDot />
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <StatusBadge
                  domain="maintenance_priority"
                  status={request.priority}
                />
                <span className="sr-only">Mức ưu tiên</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0" aria-hidden />
                Phòng {request.roomNumber} · {request.houseName}
              </span>
              {request.imageCount > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Images className="size-3.5 shrink-0" aria-hidden />
                  {request.imageCount} ảnh
                </span>
              )}
            </div>

            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="size-3.5 shrink-0" aria-hidden />
                Gửi lúc {formatDateTime(request.createdAt)}
              </span>
              {request.commentCount > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquare className="size-3.5 shrink-0" aria-hidden />
                  {request.commentCount} bình luận
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <Button
            variant="outline"
            size="lg"
            className="h-9 gap-1.5"
            nativeButton={false}
            render={<Link href={`/tai-khoan/su-co/${request.id}`} />}
          >
            Xem chi tiết
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      </article>
    </li>
  );
}
