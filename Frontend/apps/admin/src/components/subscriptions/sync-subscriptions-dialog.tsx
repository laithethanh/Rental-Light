import { ApiError, formatRetryAfter } from "@repo/api-client";
import {
  Button,
  Modal,
  SearchInput,
  Select,
  cn,
  toast,
  useCountdown,
} from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { adminPropertyApi } from "../../lib/admin-property-api";
import { adminKeys } from "../../lib/query-keys";
import {
  getSubscriptionSyncErrorMessage,
  useSyncSubscriptionsMutation,
} from "../../lib/subscription-mutations";

type SyncScope = "all" | "house";

export interface SyncSubscriptionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SyncSubscriptionsDialog({
  open,
  onOpenChange,
}: SyncSubscriptionsDialogProps) {
  const formId = useId();
  const houseSelectId = useId();
  const mutation = useSyncSubscriptionsMutation();
  const {
    secondsLeft,
    isActive: coolingDown,
    restart: restartCooldown,
  } = useCountdown(0);
  const [scope, setScope] = useState<SyncScope>("all");
  const [houseQuery, setHouseQuery] = useState("");
  const [houseId, setHouseId] = useState<number | null>(null);
  const [houseIdError, setHouseIdError] = useState<string | undefined>(
    undefined,
  );
  const [requestError, setRequestError] = useState<string | null>(null);
  const submitting = mutation.isPending;
  const houseSearch = houseQuery.trim();
  const housesQuery = useQuery({
    queryKey: adminKeys.houses({
      picker: true,
      page: 1,
      limit: 50,
      search: houseSearch,
    }),
    queryFn: () =>
      adminPropertyApi.listHouses({
        page: 1,
        limit: 50,
        search: houseSearch === "" ? undefined : houseSearch,
      }),
    enabled: open && scope === "house",
    placeholderData: (previous) => previous,
  });
  const houseCountQuery = useQuery({
    queryKey: adminKeys.houses({ syncCount: true, page: 1, limit: 1 }),
    queryFn: () => adminPropertyApi.listHouses({ page: 1, limit: 1 }),
    enabled: open,
  });
  const houseOptions = housesQuery.data?.data ?? [];
  const allHousesTotal = houseCountQuery.data?.pagination?.total;

  const handleOpenChange = (next: boolean) => {
    if (!next && submitting) return;
    onOpenChange(next);
  };

  const selectScope = (next: SyncScope) => {
    setScope(next);
    setRequestError(null);
    if (next === "all") setHouseIdError(undefined);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || coolingDown) return;

    let parsedHouseId: number | undefined;

    if (scope === "house") {
      if (houseId === null) {
        setHouseIdError("Vui lòng chọn nhà cần đồng bộ.");
        return;
      }

      parsedHouseId = houseId;
    }

    setHouseIdError(undefined);
    setRequestError(null);

    try {
      const result = await mutation.mutateAsync(parsedHouseId);
      toast.success(`Đã đồng bộ ${result.synced} nhà.`);
      setHouseQuery("");
      setHouseId(null);
      onOpenChange(false);
    } catch (error) {
      setRequestError(getSubscriptionSyncErrorMessage(error));

      if (error instanceof ApiError && error.retryAfterSeconds !== undefined) {
        restartCooldown(error.retryAfterSeconds);
      }
    }
  };

  const submitLabel = coolingDown
    ? `Thử lại sau ${formatRetryAfter(secondsLeft)}`
    : "Đồng bộ";

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      closeOnBackdrop={!submitting}
      size="lg"
      title="Đồng bộ kỳ phí"
      description="Tạo hoặc cập nhật kỳ phí quản lý theo cấu hình hiện tại."
      footer={
        <>
          <Button
            variant="outline"
            size="md"
            disabled={submitting}
            onClick={() => handleOpenChange(false)}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="md"
            loading={submitting}
            disabled={coolingDown}
            leftIcon={coolingDown ? undefined : <RefreshCw aria-hidden />}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4" noValidate>
        <fieldset className="space-y-2" disabled={submitting}>
          <legend className="text-sm font-medium text-foreground">
            Phạm vi đồng bộ
          </legend>
          <div className="space-y-2">
            <label
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors focus-within:ring-2 focus-within:ring-ring",
                scope === "all"
                  ? "border-primary bg-primary/5"
                  : "border-border hover:bg-muted/40",
              )}
            >
              <input
                type="radio"
                name="sync-scope"
                value="all"
                checked={scope === "all"}
                onChange={() => selectScope("all")}
                className="mt-0.5 size-4 accent-primary"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">
                  Tất cả nhà
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                  {allHousesTotal === undefined
                    ? "Đồng bộ mọi nhà theo cấu hình phí quản lý hiện tại."
                    : `Đồng bộ ${allHousesTotal} nhà theo cấu hình phí quản lý hiện tại.`}
                </span>
              </span>
            </label>

            <label
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors focus-within:ring-2 focus-within:ring-ring",
                scope === "house"
                  ? "border-primary bg-primary/5"
                  : "border-border hover:bg-muted/40",
              )}
            >
              <input
                type="radio"
                name="sync-scope"
                value="house"
                checked={scope === "house"}
                onChange={() => selectScope("house")}
                className="mt-0.5 size-4 accent-primary"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">
                  Một nhà
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                  Chỉ đồng bộ kỳ phí cho một nhà đã chọn.
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        {scope === "house" ? (
          <div className="space-y-2">
            <label
              htmlFor={houseSelectId}
              className="block text-sm font-medium text-foreground"
            >
              Nhà cần đồng bộ <span className="text-destructive">*</span>
            </label>
            <SearchInput
              value={houseQuery}
              onChange={setHouseQuery}
              placeholder="Tìm nhà theo tên hoặc địa chỉ…"
              ariaLabel="Tìm nhà theo tên hoặc địa chỉ"
              debounceMs={250}
            />
            <Select
              id={houseSelectId}
              aria-label="Chọn nhà cần đồng bộ"
              value={houseId === null ? "" : String(houseId)}
              disabled={submitting || housesQuery.isPending}
              aria-invalid={houseIdError !== undefined}
              onChange={(event) => {
                const nextValue = event.target.value;
                setHouseId(nextValue === "" ? null : Number(nextValue));
                if (houseIdError !== undefined) setHouseIdError(undefined);
              }}
              className={cn(
                "h-9 w-full text-sm",
                houseIdError !== undefined && "border-destructive",
              )}
            >
              <option value="">
                {housesQuery.isPending ? "Đang tải danh sách nhà…" : "Chọn nhà…"}
              </option>
              {houseOptions.map((house) => (
                <option key={house.id} value={house.id}>
                  {house.name} · #{house.id}
                </option>
              ))}
            </Select>
            {!housesQuery.isPending &&
            !housesQuery.isError &&
            houseOptions.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Không tìm thấy nhà phù hợp với “{houseSearch}”.
              </p>
            ) : null}
            {housesQuery.isError ? (
              <p role="alert" className="text-xs text-destructive">
                Không thể tải danh sách nhà. Vui lòng thử lại.
              </p>
            ) : null}
            {houseIdError !== undefined ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {houseIdError}
              </p>
            ) : null}
            {houseId !== null ? (
              <p className="text-xs text-muted-foreground">
                Đã chọn:{" "}
                <span className="font-medium text-foreground">
                  {houseOptions.find((house) => house.id === houseId)?.name ??
                    `Nhà #${houseId}`}
                </span>
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-start gap-2 rounded-xl border border-status-yellow-fg/25 bg-status-yellow-bg/60 px-3 py-2.5 text-xs leading-relaxed text-status-yellow-fg">
          <AlertTriangle
            className="mt-0.5 size-3.5 shrink-0"
            strokeWidth={1.9}
            aria-hidden
          />
          <span>
            {scope === "all"
              ? allHousesTotal === undefined
                ? "Đồng bộ có thể tạo hóa đơn mới cho kỳ hiện tại của tất cả nhà theo cấu hình phí quản lý."
                : `Đồng bộ có thể tạo hóa đơn mới cho kỳ hiện tại của ${allHousesTotal} nhà theo cấu hình phí quản lý.`
              : "Đồng bộ có thể tạo hóa đơn mới cho kỳ hiện tại của nhà đã chọn theo cấu hình phí quản lý."}
          </span>
        </div>

        {requestError !== null ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-status-red-bg/50 px-3 py-2.5 text-xs leading-relaxed font-medium text-status-red-fg"
          >
            <AlertTriangle
              className="mt-0.5 size-3.5 shrink-0"
              strokeWidth={1.9}
              aria-hidden
            />
            <span>{requestError}</span>
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
