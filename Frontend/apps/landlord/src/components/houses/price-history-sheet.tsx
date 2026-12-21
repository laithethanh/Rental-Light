import type { Service } from "@repo/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Sheet, TextField, toast } from "@repo/ui";
import { History } from "lucide-react";
import { useEffect, useState } from "react";
import { getErrorMessage, refreshOnConflict } from "../../lib/errors";
import { formatDateValue } from "../../lib/format";
import { landlordPropertyApi } from "../../lib/landlord-property-api";
import { sanitizeMoneyInput, toMoneyInput } from "../../lib/property";
import { queryKeys } from "../../lib/query-keys";
import { MoneyText } from "../ui/money-text";
import { ErrorBlock, LoadingBlock } from "../ui/states";

const todayInput = (): string => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

export interface PriceHistorySheetProps {
  service: Service | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  locked: boolean;
}

export function PriceHistorySheet({
  service,
  open,
  onOpenChange,
  canManage,
  locked,
}: PriceHistorySheetProps) {
  const queryClient = useQueryClient();
  const serviceId = service?.id ?? null;

  const [price, setPrice] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(todayInput);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPrice(service === null ? "" : toMoneyInput(service.price));
    setEffectiveFrom(todayInput());
    setError(null);
  }, [open, service]);

  const historyQuery = useQuery({
    queryKey: queryKeys.servicePriceHistory(serviceId ?? 0),
    queryFn: () => landlordPropertyApi.listServicePriceHistory(serviceId as number),
    enabled: open && serviceId !== null,
  });

  const addMutation = useMutation({
    mutationFn: () =>
      landlordPropertyApi.addServicePrice(serviceId as number, {
        price,
        effectiveFrom,
      }),
    onSuccess: async () => {
      toast.success("Đã thêm mốc giá mới.");
      setError(null);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.servicePriceHistory(serviceId as number),
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.service(serviceId as number) });
      if (service !== null) {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.houseServiceList(service.houseId),
        });
      }
    },
    onError: (mutationError) => {
      refreshOnConflict(queryClient, mutationError, service?.houseId ?? null);
      const message = getErrorMessage(
        mutationError,
        "Không thể thêm mốc giá mới. Vui lòng thử lại.",
        "Không thể thêm mốc giá mới vì lịch sử giá dịch vụ vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
      );
      setError(message);
      toast.error(message);
    },
  });

  const disabled = locked || !canManage;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="md"
      title={service === null ? "Lịch sử giá" : `Lịch sử giá · ${service.name}`}
      description="Mỗi mốc giá áp dụng từ ngày hiệu lực và được dùng khi lập hóa đơn."
    >
      <div className="space-y-5">
        {!disabled ? (
          <section className="space-y-3 rounded-xl border border-border bg-muted/30 p-3.5">
            <h3 className="text-sm font-semibold text-foreground">
              Thêm mốc giá mới
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="Đơn giá"
                required
                inputMode="decimal"
                placeholder={service?.price ?? ""}
                value={price}
                onChange={(event) =>
                  setPrice(sanitizeMoneyInput(event.target.value))
                }
              />
              <TextField
                label="Ngày hiệu lực"
                required
                type="date"
                value={effectiveFrom}
                onChange={(event) => setEffectiveFrom(event.target.value)}
              />
            </div>
            {error !== null ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            ) : null}
            <Button
              size="sm"
              loading={addMutation.isPending}
              leftIcon={<History className="size-3.5" strokeWidth={2} aria-hidden />}
              onClick={() => {
                if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(price)) {
                  setError("Đơn giá không hợp lệ.");
                  return;
                }
                if (effectiveFrom === "") {
                  setError("Vui lòng chọn ngày hiệu lực.");
                  return;
                }
                addMutation.mutate();
              }}
            >
              Lưu mốc giá
            </Button>
          </section>
        ) : (
          <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            {locked
              ? "Gói quản lý đang bị khóa nên không thể cập nhật giá."
              : "Bạn không có quyền cập nhật giá dịch vụ."}
          </p>
        )}

        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">Các mốc giá</h3>
          {historyQuery.isLoading ? (
            <LoadingBlock label="Đang tải lịch sử giá..." rows={2} />
          ) : historyQuery.isError ? (
            <ErrorBlock
              error={historyQuery.error}
              title="Không tải được lịch sử giá"
              onRetry={() => void historyQuery.refetch()}
              retrying={historyQuery.isFetching}
              compact
            />
          ) : (historyQuery.data ?? []).length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
              Chưa có lịch sử giá.
            </p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {(historyQuery.data ?? []).map((item, index) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 bg-card px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground">
                      Hiệu lực từ {formatDateValue(item.effectiveFrom)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Cập nhật {formatDateValue(item.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {index === 0 ? (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        Mới nhất
                      </span>
                    ) : null}
                    <MoneyText
                      value={item.price}
                      className="text-sm font-semibold tabular-nums"
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Sheet>
  );
}
