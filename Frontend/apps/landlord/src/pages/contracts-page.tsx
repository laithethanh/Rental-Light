import type { ContractStatus } from "@repo/types";
import { Button, EmptyState } from "@repo/ui";
import { Select } from "../components/ui/select";
import {
  FileSignature,
  Plus,
  RefreshCw,
  Search,
  SearchX,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ContractCard } from "../components/contracts/contract-card";
import { SubscriptionLockBanner } from "../components/ui/subscription-lock-banner";
import { PageHeader } from "../components/ui/page-header";
import { StatusTabs } from "../components/ui/status-tabs";
import {
  ErrorBlock,
  LoadingBlock,
  PageSkeleton,
} from "../components/ui/states";
import { useContracts } from "../hooks/use-contracts";
import { useHouseWritable } from "../hooks/use-house-writable";
import { usePermissions } from "../hooks/use-permissions";
import { useHouseContext } from "../lib/house-context";
import { PERMISSION_CODES } from "../lib/permissions";
import { cn } from "../lib/cn";

const CONTRACT_TABS = [
  { value: "all", label: "Tất cả" },
  { value: "draft", label: "Nháp" },
  { value: "pending_signature", label: "Chờ ký" },
  { value: "active", label: "Đang hiệu lực" },
  { value: "finished", label: "Đã kết thúc" },
  { value: "terminated", label: "Đã chấm dứt" },
  { value: "liquidated", label: "Đã thanh lý" },
] as const;

const resolveStatus = (raw: string | null): string => {
  if (raw === null) return "all";
  return CONTRACT_TABS.some((tab) => tab.value === raw) ? raw : "all";
};

const EMPTY_COPY: Record<string, { title: string; description: string }> = {
  all: {
    title: "Chưa có hợp đồng nào",
    description:
      "Tạo hợp đồng thuê để bắt đầu quản lý người ở, hoá đơn và bàn giao tài sản.",
  },
  active: {
    title: "Không có hợp đồng đang hiệu lực",
    description: "Hợp đồng đã kích hoạt sẽ xuất hiện tại đây.",
  },
  pending_signature: {
    title: "Không có hợp đồng chờ ký",
    description: "Hợp đồng đã gửi khách thuê ký sẽ nằm trong mục này.",
  },
  draft: {
    title: "Không có hợp đồng nháp",
    description: "Hợp đồng vừa tạo nhưng chưa gửi ký sẽ nằm trong mục này.",
  },
  finished: {
    title: "Chưa có hợp đồng kết thúc",
    description: "Hợp đồng hết hạn hoặc đã kết thúc sẽ được lưu tại đây.",
  },
  terminated: {
    title: "Chưa có hợp đồng chấm dứt",
    description:
      "Hợp đồng dừng trước hạn hoặc huỷ trước khi kích hoạt sẽ nằm trong mục này.",
  },
  liquidated: {
    title: "Chưa có hợp đồng thanh lý",
    description: "Hợp đồng đã chốt nghĩa vụ và quyết toán sẽ được lưu tại đây.",
  },
};

const normalize = (value: string): string =>
  value.toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function ContractsPage() {
  const params = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const houseContext = useHouseContext();
  const permissions = usePermissions();
  const [search, setSearch] = useState("");

  const routeHouseIdRaw = Number(params.houseId);
  const routeHouseId =
    Number.isInteger(routeHouseIdRaw) && routeHouseIdRaw > 0
      ? routeHouseIdRaw
      : null;

  const tab = resolveStatus(searchParams.get("status"));
  const queryStatus: ContractStatus | undefined =
    tab === "all" ? undefined : (tab as ContractStatus);

  const houseParamRaw = Number(searchParams.get("house"));
  const houseFilter =
    Number.isInteger(houseParamRaw) && houseParamRaw > 0
      ? houseParamRaw
      : null;
  const scopeHouseId = routeHouseId ?? houseFilter;

  const house =
    houseContext.houses.find((item) => item.id === scopeHouseId) ?? null;
  const listQuery = useContracts({ status: queryStatus, houseId: scopeHouseId });
  const subscription = useHouseWritable(scopeHouseId);
  const locked = subscription.locked;
  const createPath =
    routeHouseId === null
      ? "/contracts/new"
      : `/houses/${routeHouseId}/contracts/new`;

  const items = useMemo(
    () => listQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [listQuery.data],
  );

  const visibleItems = useMemo(() => {
    const keyword = normalize(search.trim());
    if (keyword === "") return items;
    return items.filter((contract) => {
      const haystack = normalize(
        [
          contract.contractCode,
          contract.tenant.fullName ?? "",
          contract.tenant.phone ?? "",
          contract.room.roomNumber,
          contract.room.house.name,
        ].join(" "),
      );
      return haystack.includes(keyword);
    });
  }, [items, search]);

  const setTab = (next: string) => {
    const updated = new URLSearchParams(searchParams);
    if (next === "all") updated.delete("status");
    else updated.set("status", next);
    setSearchParams(updated, { replace: true });
  };

  const setHouseFilter = (value: string) => {
    const updated = new URLSearchParams(searchParams);
    if (value === "") updated.delete("house");
    else updated.set("house", value);
    setSearchParams(updated, { replace: true });
  };

  if (permissions.isLoading) {
    return <PageSkeleton showMetrics={false} />;
  }

  if (!permissions.has(PERMISSION_CODES.CONTRACT_VIEW)) {
    return (
      <div className="space-y-5">
        <PageHeader title="Hợp đồng" />
        <EmptyState
          icon={<SearchX className="size-5" strokeWidth={1.8} />}
          title="Bạn không có quyền xem hợp đồng"
          description="Liên hệ chủ tài khoản để được cấp quyền quản lý hợp đồng."
        />
      </div>
    );
  }

  const canManage = permissions.has(PERMISSION_CODES.CONTRACT_MANAGE);
  const canCreate = canManage && !locked;
  const emptyCopy = EMPTY_COPY[tab] ?? EMPTY_COPY.all;
  const searching = search.trim() !== "";

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={
          routeHouseId !== null
            ? [
                { label: "Nhà trọ", to: "/houses" },
                {
                  label: house?.name ?? "Nhà trọ",
                  to: `/houses/${routeHouseId}`,
                },
                { label: "Hợp đồng" },
              ]
            : undefined
        }
        title="Hợp đồng"
        description={
          house !== null
            ? `Quản lý hợp đồng thuê, người ở và bàn giao tại ${house.name}.`
            : "Quản lý hợp đồng thuê theo phòng, người ở và bàn giao tài sản."
        }
        actions={
          <>
            <Button
              variant="outline"
              loading={listQuery.isFetching && !listQuery.isFetchingNextPage}
              leftIcon={<RefreshCw />}
              onClick={() => void listQuery.refetch()}
            >
              Làm mới
            </Button>
            {canCreate ? (
              <Link to={createPath}>
                <Button leftIcon={<Plus />}>Tạo hợp đồng</Button>
              </Link>
            ) : canManage ? (
              <Button
                leftIcon={<Plus />}
                disabled
                title="Gói quản lý đã khóa nên chưa thể tạo hợp đồng mới"
              >
                Tạo hợp đồng
              </Button>
            ) : null}
          </>
        }
      />

      {locked ? <SubscriptionLockBanner description="Gia hạn gói để tạo hợp đồng mới cho nhà này." /> : null}

      <div className="surface-panel space-y-3 p-3 sm:p-4">
        <StatusTabs
          tabs={CONTRACT_TABS}
          value={tab}
          onValueChange={setTab}
          ariaLabel="Lọc hợp đồng theo trạng thái"
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.9}
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm mã HĐ, khách thuê, phòng..."
              aria-label="Tìm hợp đồng"
              className={cn(
                "h-9 w-full rounded-lg border border-border bg-background pr-8 pl-9 text-sm text-foreground transition-colors outline-none",
                "placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30",
              )}
            />
            {searching ? (
              <button
                type="button"
                aria-label="Xoá tìm kiếm"
                onClick={() => setSearch("")}
                className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" strokeWidth={2} aria-hidden />
              </button>
            ) : null}
          </div>

          {routeHouseId === null && houseContext.houses.length > 0 ? (
            <Select
              aria-label="Lọc theo nhà"
              value={houseFilter === null ? "" : String(houseFilter)}
              onChange={(event) => setHouseFilter(event.target.value)}
              className="h-9 w-full sm:w-56"
            >
              <option value="">Tất cả nhà trọ</option>
              {houseContext.houses.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.name}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
        {searching && visibleItems.length !== items.length ? (
          <p className="text-xs text-muted-foreground">
            Hiển thị {visibleItems.length}/{items.length} hợp đồng đã tải.
          </p>
        ) : null}
      </div>

      {listQuery.isLoading ? (
        <LoadingBlock label="Đang tải hợp đồng..." variant="list" rows={5} />
      ) : listQuery.isError ? (
        <ErrorBlock
          error={listQuery.error}
          onRetry={() => void listQuery.refetch()}
          retrying={listQuery.isFetching}
          title="Không thể tải hợp đồng"
        />
      ) : visibleItems.length === 0 ? (
        <EmptyState
          icon={
            searching ? (
              <Search className="size-5" strokeWidth={1.8} />
            ) : (
              <FileSignature className="size-5" strokeWidth={1.8} />
            )
          }
          title={searching ? "Không tìm thấy hợp đồng phù hợp" : emptyCopy.title}
          description={
            searching
              ? "Thử từ khoá khác hoặc tải thêm hợp đồng để tìm trong toàn bộ danh sách."
              : emptyCopy.description
          }
          action={
            searching && listQuery.hasNextPage ? (
              <Button
                variant="outline"
                loading={listQuery.isFetchingNextPage}
                onClick={() => void listQuery.fetchNextPage()}
              >
                Tải thêm hợp đồng
              </Button>
            ) : canCreate && tab === "all" ? (
              <Link to={createPath}>
                <Button leftIcon={<Plus />}>Tạo hợp đồng đầu tiên</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            Đã tải {visibleItems.length} hợp đồng
            {listQuery.hasNextPage ? " · còn hợp đồng khác" : ""}
          </p>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibleItems.map((contract) => (
              <li key={contract.id}>
                <ContractCard
                  contract={contract}
                  houseId={routeHouseId}
                  className="h-full"
                />
              </li>
            ))}
          </ul>
          {listQuery.hasNextPage ? (
            <div className="flex justify-center pt-1">
              <Button
                variant="outline"
                loading={listQuery.isFetchingNextPage}
                onClick={() => void listQuery.fetchNextPage()}
              >
                Tải thêm hợp đồng
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
