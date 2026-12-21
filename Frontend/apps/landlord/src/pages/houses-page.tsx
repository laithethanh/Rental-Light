import type { CreateHouseInput, UpdateHouseInput } from "@repo/api-client";
import { getStatusMeta } from "@repo/formatters";
import {
  HOUSE_LISTING_STATUSES,
  type HouseListingStatus,
} from "@repo/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  EmptyState,
  Pagination,
  TextField,
  toast,
} from "@repo/ui";
import { Select } from "../components/ui/select";
import { Building2, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { HouseCard } from "../components/houses/house-card";
import { HouseFormModal } from "../components/houses/house-form-modal";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, LoadingBlock } from "../components/ui/states";
import { usePermissions } from "@repo/ui/vite";
import { ApiError } from "../lib/errors";
import { landlordPropertyApi } from "../lib/landlord-property-api";
import { PERMISSION_CODES } from "@repo/types";
import { queryKeys } from "../lib/query-keys";

const PAGE_SIZE = 12;

const isListingStatus = (value: string | null): value is HouseListingStatus =>
  value !== null &&
  (HOUSE_LISTING_STATUSES as readonly string[]).includes(value);

export function HousesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const permissions = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const canView = permissions.has(PERMISSION_CODES.HOUSE_VIEW);
  const canCreate = permissions.has(PERMISSION_CODES.HOUSE_CREATE);

  const pageParam = Number(searchParams.get("page") ?? "1");
  const page = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;
  const statusParam = searchParams.get("status");
  const listingStatus = isListingStatus(statusParam) ? statusParam : undefined;
  const q = searchParams.get("q") ?? "";

  const [searchInput, setSearchInput] = useState(q);

  const createOpen = searchParams.get("action") === "create";

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  const setParams = (patch: Record<string, string | null>, resetPage = true) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === "") next.delete(key);
        else next.set(key, value);
      }
      if (resetPage) next.delete("page");
      return next;
    });
  };

  useEffect(() => {
    if (searchInput === q) return;
    const timer = window.setTimeout(() => {
      setParams({ q: searchInput.trim() === "" ? null : searchInput.trim() });
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput, q]);

  const params = useMemo(
    () => ({
      page,
      limit: PAGE_SIZE,
      ...(q.trim() === "" ? {} : { search: q.trim() }),
      ...(listingStatus === undefined ? {} : { listingStatus }),
    }),
    [page, q, listingStatus],
  );

  const housesQuery = useQuery({
    queryKey: queryKeys.houseList(params),
    queryFn: () => landlordPropertyApi.listHouses(params),
    enabled: permissions.permissions.length > 0 && canView,
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });

  const invalidateHouses = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.houses() });
  };

  const createMutation = useMutation({
    mutationFn: (input: CreateHouseInput) =>
      landlordPropertyApi.createHouse(input),
    onSuccess: async (house) => {
      toast.success(`Đã tạo nhà ${house.name}.`);
      setParams({ action: null }, false);
      await invalidateHouses();
      navigate(`/houses/${house.id}`);
    },
  });

  const handleCreate = async (input: CreateHouseInput | UpdateHouseInput) => {
    await createMutation.mutateAsync(input as CreateHouseInput);
  };

  const houses = housesQuery.data?.data ?? [];
  const pagination = housesQuery.data?.pagination ?? null;
  const total = pagination?.total ?? houses.length;

  const header = (
    <PageHeader
      title="Nhà trọ"
      description="Quản lý thông tin nhà, phòng, dịch vụ và ảnh cho thuê."
      actions={
        canCreate ? (
          <Button
            leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
            onClick={() => setParams({ action: "create" }, false)}
          >
            Thêm nhà
          </Button>
        ) : undefined
      }
    />
  );

  if (!permissions.isLoading && !canView) {
    return (
      <div className="space-y-5">
        {header}
        <ErrorBlock
          title="Không có quyền truy cập"
          error={new ApiError(403, "Tài khoản của bạn chưa được cấp quyền xem danh sách nhà trọ.")}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {header}

      <section className="surface-panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
        <div className="min-w-0 flex-1">
          <TextField
            aria-label="Tìm kiếm nhà"
            placeholder="Tìm theo tên, địa chỉ, slug..."
            leftIcon={<Search className="size-4" strokeWidth={1.8} aria-hidden />}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            disabled={!canView}
          />
        </div>
        <div className="flex items-center gap-2">
          <Select
            aria-label="Lọc theo trạng thái"
            className="w-full sm:w-48"
            value={listingStatus ?? ""}
            onChange={(event) => {
              setParams({ status: event.target.value });
            }}
            disabled={!canView}
          >
            <option value="">Tất cả trạng thái</option>
            {HOUSE_LISTING_STATUSES.map((status) => (
              <option key={status} value={status}>
                {getStatusMeta("listing", status).label}
              </option>
            ))}
          </Select>
        </div>
      </section>

      {housesQuery.isLoading ? (
        <LoadingBlock label="Đang tải danh sách nhà..." rows={4} />
      ) : housesQuery.isError ? (
        <ErrorBlock
          error={housesQuery.error}
          title="Không tải được danh sách nhà"
          onRetry={() => void housesQuery.refetch()}
          retrying={housesQuery.isFetching}
        />
      ) : houses.length === 0 ? (
        hasFilters(q, listingStatus) ? (
          <EmptyState
            icon={<Search className="size-5" strokeWidth={1.8} aria-hidden />}
            title="Không tìm thấy nhà phù hợp"
            description="Thử từ khóa khác hoặc bỏ bộ lọc trạng thái."
            action={
              <Button variant="outline" onClick={() => setParams({ q: null, status: null })}>
                Xóa bộ lọc
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<Building2 className="size-5" strokeWidth={1.8} aria-hidden />}
            title="Chưa có nhà nào"
            description="Thêm nhà trọ đầu tiên để bắt đầu quản lý phòng, dịch vụ và hợp đồng."
            action={
              canCreate ? (
                <Button
                  leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
                  onClick={() => setParams({ action: "create" }, false)}
                >
                  Tạo nhà đầu tiên
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground tabular-nums">
              {total} nhà
              {housesQuery.isFetching ? " · đang cập nhật" : ""}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {houses.map((house) => (
              <HouseCard key={house.id} house={house} />
            ))}
          </div>

          {pagination !== null && pagination.totalPages > 1 ? (
            <Pagination
              page={pagination.page}
              limit={pagination.limit}
              total={pagination.total}
              totalPages={pagination.totalPages}
              itemLabel="nhà"
              onPageChange={(next) => setParams({ page: String(next) }, false)}
            />
          ) : null}
        </>
      )}

      <HouseFormModal
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) setParams({ action: null }, false);
          else setParams({ action: "create" }, false);
        }}
        house={null}
        onSubmit={handleCreate}
      />
    </div>
  );
}

const hasFilters = (q: string, status: HouseListingStatus | undefined): boolean =>
  q.trim() !== "" || status !== undefined;
