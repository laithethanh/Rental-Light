"use client";

import { FileText, Inbox, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CONTRACT_STATUSES,
  type ContractStatus,
} from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { EmptyState } from "@/components/data/empty-state";
import { LoadMore } from "@/components/data/load-more";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { Alert } from "@/components/feedback/alert";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { getStatusMeta } from "@/lib/format";
import { ContractCard } from "./contract-card";
import { useContracts } from "./queries";
import { StatusFilter } from "@/components/portal/lease/status-filter";

const STATUS_OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  ...CONTRACT_STATUSES.map((status) => ({
    value: status,
    label: getStatusMeta("contract", status).label,
  })),
];

const toStatus = (value: string): ContractStatus | undefined =>
  value === ""
    ? undefined
    : (CONTRACT_STATUSES as readonly string[]).includes(value)
      ? (value as ContractStatus)
      : undefined;

export function ContractsPage() {
  const [statusValue, setStatusValue] = useState("");
  const status = toStatus(statusValue);
  const query = useContracts(status);

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.data) ?? [],
    [query.data],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Hợp đồng của tôi"
        description="Xem điều khoản thuê, người ở, lịch sử điều chỉnh giá và biên bản bàn giao."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {query.data === undefined
            ? "Đang tải…"
            : `Đã hiển thị ${items.length} hợp đồng${query.hasNextPage ? " · còn nữa, bấm “Tải thêm” bên dưới" : ""}`}
        </p>
        <StatusFilter
          id="contract-status"
          label="Lọc hợp đồng theo trạng thái"
          value={statusValue}
          options={STATUS_OPTIONS}
          onChange={setStatusValue}
        />
      </div>

      {query.isPending ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 3 }).map((_, index) => (
            <SkeletonCard key={index} variant="row" />
          ))}
        </div>
      ) : query.isError ? (
        <Alert variant="destructive" title="Không tải được hợp đồng">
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
        <EmptyState
          icon={<Inbox className="size-6" aria-hidden />}
          title="Bạn chưa có hợp đồng"
          description="Khi hợp đồng thuê được lập, bạn sẽ theo dõi điều khoản và biên bản bàn giao tại đây."
          action={
            <Button
              nativeButton={false}
              render={<Link href="/tin-dang" />}
              className="gap-1.5"
            >
              <FileText className="size-4" aria-hidden />
              Tìm phòng ngay
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <ul className="space-y-3">
            {items.map((contract) => (
              <li key={contract.id}>
                <ContractCard contract={contract} />
              </li>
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
