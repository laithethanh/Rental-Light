import type {
  CreateServiceInput,
  UpdateServiceInput,
} from "@repo/api-client";
import type { Service } from "@repo/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Pagination,
  TextField,
  toast,
} from "@repo/ui";
import { Select } from "../ui/select";
import { History, Pencil, Plus, Power, Search, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getErrorMessage, refreshOnConflict } from "../../lib/errors";
import { landlordPropertyApi } from "../../lib/landlord-property-api";
import { SERVICE_CALC_TYPE_LABEL } from "../../lib/property";
import { queryKeys } from "../../lib/query-keys";
import { MoneyText } from "../ui/money-text";
import { ErrorBlock, LoadingBlock } from "../ui/states";
import { PriceHistorySheet } from "./price-history-sheet";
import { ServiceFormModal } from "./service-form-modal";

const PAGE_SIZE = 20;

export interface ServicesTabProps {
  houseId: number;
  canManage: boolean;
  locked: boolean;
}

export function ServicesTab({ houseId, canManage, locked }: ServicesTabProps) {
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [historyService, setHistoryService] = useState<Service | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Service | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const params = useMemo(
    () => ({
      page,
      limit: PAGE_SIZE,
      ...(search === "" ? {} : { search }),
      ...(activeFilter === "" ? {} : { isActive: activeFilter }),
    }),
    [page, search, activeFilter],
  );

  const servicesQuery = useQuery({
    queryKey: queryKeys.houseServiceList(houseId, params),
    queryFn: () => landlordPropertyApi.listServices(houseId, params),
    staleTime: 20_000,
    placeholderData: (previous) => previous,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({
      queryKey: queryKeys.houseServiceList(houseId),
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.house(houseId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.houses() });
  };

  const saveMutation = useMutation({
    mutationFn: async (input: CreateServiceInput | UpdateServiceInput) => {
      if (editing === null) {
        return landlordPropertyApi.createService(
          houseId,
          input as CreateServiceInput,
        );
      }
      return landlordPropertyApi.updateService(editing.id, input);
    },
    onSuccess: async () => {
      toast.success(
        editing === null ? "Đã tạo dịch vụ." : "Đã cập nhật dịch vụ.",
      );
      setFormOpen(false);
      setEditing(null);
      await invalidate();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      const action =
        editing === null ? "Không thể tạo dịch vụ" : "Không thể cập nhật dịch vụ";
      toast.error(
        getErrorMessage(
          error,
          `${action}. Vui lòng thử lại.`,
          `${action} vì thông tin dịch vụ vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`,
        ),
      );
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (service: Service) =>
      landlordPropertyApi.updateService(service.id, {
        isActive: !service.isActive,
      }),
    onSuccess: async (updated) => {
      toast.success(
        updated.isActive ? "Đã bật lại dịch vụ." : "Đã ngừng dịch vụ.",
      );
      await invalidate();
    },
    onError: (error, service) => {
      refreshOnConflict(queryClient, error, houseId);
      const action = service.isActive
        ? "Không thể ngừng dịch vụ"
        : "Không thể bật lại dịch vụ";
      toast.error(
        getErrorMessage(
          error,
          `${action}. Vui lòng thử lại.`,
          `${action} vì thông tin dịch vụ vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`,
        ),
      );
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (serviceId: number) =>
      landlordPropertyApi.deleteService(serviceId),
    onSuccess: async () => {
      toast.success("Đã ngừng dịch vụ.");
      setDeactivateTarget(null);
      await invalidate();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      toast.error(
        getErrorMessage(
          error,
          "Không thể xóa dịch vụ. Vui lòng thử lại.",
          "Không thể xóa dịch vụ vì dịch vụ vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  const services = servicesQuery.data?.data ?? [];
  const pagination = servicesQuery.data?.pagination ?? null;
  const writeBlocked = locked || !canManage;

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="surface-panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
        <div className="min-w-0 flex-1">
          <TextField
            aria-label="Tìm dịch vụ"
            placeholder="Tìm theo tên dịch vụ..."
            leftIcon={<Search className="size-4" strokeWidth={1.8} aria-hidden />}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
        </div>
        <Select
          aria-label="Lọc trạng thái dịch vụ"
          className="w-full sm:w-44"
          value={activeFilter}
          onChange={(event) => {
            const value = event.target.value;
            setActiveFilter(value === "true" || value === "false" ? value : "");
            setPage(1);
          }}
        >
          <option value="">Tất cả dịch vụ</option>
          <option value="true">Đang sử dụng</option>
          <option value="false">Đã ngừng</option>
        </Select>
        {canManage ? (
          <Button
            className="shrink-0"
            leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
            onClick={openCreate}
            disabled={writeBlocked}
          >
            Thêm dịch vụ
          </Button>
        ) : null}
      </div>

      {writeBlocked ? (
        <p className="rounded-xl border border-border bg-muted px-3.5 py-2.5 text-xs text-muted-foreground">
          {locked
            ? "Gói quản lý đang bị khóa nên không thể thay đổi dịch vụ."
            : "Bạn không có quyền quản lý dịch vụ của nhà này."}
        </p>
      ) : null}

      {servicesQuery.isLoading ? (
        <LoadingBlock label="Đang tải danh sách dịch vụ..." rows={4} />
      ) : servicesQuery.isError ? (
        <ErrorBlock
          error={servicesQuery.error}
          title="Không tải được dịch vụ của nhà"
          onRetry={() => void servicesQuery.refetch()}
          retrying={servicesQuery.isFetching}
        />
      ) : services.length === 0 ? (
        search !== "" || activeFilter !== "" ? (
          <EmptyState
            icon={<Search className="size-5" strokeWidth={1.8} aria-hidden />}
            title="Không tìm thấy dịch vụ"
            description="Thử từ khóa khác hoặc bỏ bộ lọc."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearchInput("");
                  setActiveFilter("");
                }}
              >
                Xóa bộ lọc
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<Sparkles className="size-5" strokeWidth={1.8} aria-hidden />}
            title="Chưa có dịch vụ nào"
            description="Thêm điện, nước, internet… để gán cho phòng và tính vào hóa đơn."
            action={
              canManage ? (
                <Button
                  leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
                  onClick={openCreate}
                  disabled={writeBlocked}
                >
                  Thêm dịch vụ đầu tiên
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <>
          <div className="surface-panel overflow-hidden">
            <ul className="divide-y divide-border">
              {services.map((service) => (
                <li
                  key={service.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                      <Sparkles className="size-4" strokeWidth={1.9} aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {service.name}
                        </p>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {SERVICE_CALC_TYPE_LABEL[service.calcType]}
                        </span>
                        {!service.isActive ? (
                          <span className="rounded-full bg-status-gray-bg px-2 py-0.5 text-[10px] font-semibold text-status-gray-fg">
                            Đã ngừng
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <MoneyText
                          value={service.price}
                          className="text-xs font-semibold"
                        />
                        <span aria-hidden>·</span>
                        <span>{service.unit}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<History className="size-3.5" strokeWidth={1.9} aria-hidden />}
                      onClick={() => setHistoryService(service)}
                    >
                      Lịch sử giá
                    </Button>
                    {canManage ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={writeBlocked}
                          leftIcon={<Pencil className="size-3.5" strokeWidth={1.9} aria-hidden />}
                          onClick={() => {
                            setEditing(service);
                            setFormOpen(true);
                          }}
                        >
                          Sửa
                        </Button>
                        {service.isActive ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={writeBlocked || toggleMutation.isPending}
                            leftIcon={<Power className="size-3.5" strokeWidth={1.9} aria-hidden />}
                            onClick={() => setDeactivateTarget(service)}
                          >
                            Ngừng
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={writeBlocked || toggleMutation.isPending}
                            onClick={() => toggleMutation.mutate(service)}
                          >
                            Bật lại
                          </Button>
                        )}
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {pagination !== null && pagination.totalPages > 1 ? (
            <Pagination
              page={pagination.page}
              limit={pagination.limit}
              total={pagination.total}
              totalPages={pagination.totalPages}
              itemLabel="dịch vụ"
              onPageChange={setPage}
            />
          ) : null}
        </>
      )}

      <ServiceFormModal
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditing(null);
        }}
        service={editing}
        onSubmit={async (input) => {
          await saveMutation.mutateAsync(input);
        }}
      />

      <PriceHistorySheet
        service={historyService}
        open={historyService !== null}
        onOpenChange={(open) => {
          if (!open) setHistoryService(null);
        }}
        canManage={canManage}
        locked={locked}
      />

      <ConfirmDialog
        open={deactivateTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null);
        }}
        title={`Ngừng dịch vụ ${deactivateTarget?.name ?? ""}?`}
        description="Dịch vụ sẽ không được gán cho phòng mới. Các phòng đang dùng và hóa đơn đã phát hành vẫn được giữ nguyên."
        confirmLabel="Ngừng dịch vụ"
        variant="destructive"
        loading={deactivateMutation.isPending}
        onConfirm={() => {
          if (deactivateTarget !== null) {
            deactivateMutation.mutate(deactivateTarget.id);
          }
        }}
      />
    </div>
  );
}
