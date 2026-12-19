import { ApiError, formatRetryAfter } from "@repo/api-client";
import {
  Button,
  Modal,
  TextField,
  cn,
  toast,
  useCountdown,
} from "@repo/ui";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import {
  getSubscriptionSyncErrorMessage,
  useSyncSubscriptionsMutation,
} from "../../lib/subscription-mutations";

type SyncScope = "all" | "house";

const HOUSE_ID_PATTERN = /^[1-9]\d*$/;

export interface SyncSubscriptionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SyncSubscriptionsDialog({
  open,
  onOpenChange,
}: SyncSubscriptionsDialogProps) {
  const formId = useId();
  const mutation = useSyncSubscriptionsMutation();
  const {
    secondsLeft,
    isActive: coolingDown,
    restart: restartCooldown,
  } = useCountdown(0);
  const [scope, setScope] = useState<SyncScope>("all");
  const [houseId, setHouseId] = useState("");
  const [houseIdError, setHouseIdError] = useState<string | undefined>(
    undefined,
  );
  const [requestError, setRequestError] = useState<string | null>(null);
  const submitting = mutation.isPending;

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
      const trimmed = houseId.trim();
      const numeric = Number(trimmed);

      if (!HOUSE_ID_PATTERN.test(trimmed) || !Number.isSafeInteger(numeric)) {
        setHouseIdError("ID nhà phải là số nguyên dương.");
        return;
      }

      parsedHouseId = numeric;
    }

    setHouseIdError(undefined);
    setRequestError(null);

    try {
      const result = await mutation.mutateAsync(parsedHouseId);
      toast.success(`Đã đồng bộ ${result.synced} nhà.`);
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
            Huỷ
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
                  Đồng bộ mọi nhà theo cấu hình phí quản lý hiện tại.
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
                  Chỉ đồng bộ kỳ phí cho một nhà theo ID.
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        {scope === "house" ? (
          <TextField
            label="ID nhà"
            required
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            placeholder="Ví dụ: 88"
            value={houseId}
            error={houseIdError}
            hint="ID nhà là số nguyên dương trong hệ thống."
            disabled={submitting}
            onChange={(event) => {
              setHouseId(event.target.value);
              if (houseIdError !== undefined) setHouseIdError(undefined);
            }}
          />
        ) : null}

        <div className="flex items-start gap-2 rounded-xl border border-status-yellow-fg/25 bg-status-yellow-bg/60 px-3 py-2.5 text-xs leading-relaxed text-status-yellow-fg">
          <AlertTriangle
            className="mt-0.5 size-3.5 shrink-0"
            strokeWidth={1.9}
            aria-hidden
          />
          <span>
            Đồng bộ có thể tạo hoá đơn mới cho kỳ hiện tại theo cấu hình phí quản
            lý.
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
