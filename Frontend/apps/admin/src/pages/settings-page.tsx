import type { AppSettings, UpdateAppSettingsInput } from "@repo/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Save, Settings2 } from "lucide-react";
import { useState } from "react";
import { settingsApi } from "../lib/settings-api";

export function SettingsPage() {
  const query = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => settingsApi.get(),
  });

  if (query.isPending) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Đang tải cấu hình…
      </div>
    );
  }

  if (query.isError || query.data === undefined) {
    return (
      <div className="rounded-xl border border-border bg-card py-16 text-center text-sm text-destructive">
        Không tải được cấu hình hệ thống.
      </div>
    );
  }

  return <SettingsForm settings={query.data} />;
}

function SettingsForm({ settings }: { settings: AppSettings }) {
  const queryClient = useQueryClient();
  const [vatPercent, setVatPercent] = useState(settings.vatPercent);
  const [pricePerRoom, setPricePerRoom] = useState(
    settings.subscriptionPricePerRoom,
  );
  const [graceDays, setGraceDays] = useState(
    String(settings.subscriptionGraceDays),
  );
  const [warnDays, setWarnDays] = useState(
    String(settings.subscriptionWarnDaysBefore),
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (input: UpdateAppSettingsInput) => settingsApi.update(input),
    onSuccess: (result) => {
      setError(null);
      setNotice(
        result.synced === null
          ? "Đã lưu cấu hình."
          : `Đã lưu cấu hình và đồng bộ ${result.synced} nhà.`,
      );
      void queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
    },
    onError: () => {
      setNotice(null);
      setError("Không lưu được cấu hình. Vui lòng kiểm tra lại dữ liệu.");
    },
  });

  const filled =
    vatPercent.trim() !== "" &&
    pricePerRoom.trim() !== "" &&
    graceDays.trim() !== "" &&
    warnDays.trim() !== "";

  const vatValue = Number(vatPercent);
  const priceValue = Number(pricePerRoom);
  const graceValue = Number(graceDays);
  const warnValue = Number(warnDays);

  const valid =
    filled &&
    Number.isFinite(vatValue) &&
    vatValue >= 0 &&
    vatValue <= 100 &&
    Number.isFinite(priceValue) &&
    priceValue >= 0 &&
    Number.isInteger(graceValue) &&
    graceValue >= 0 &&
    graceValue <= 30 &&
    Number.isInteger(warnValue) &&
    warnValue >= 0 &&
    warnValue <= 30;

  const inputClass =
    "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";

  const submit = () => {
    save.mutate({
      vatPercent: vatValue,
      subscriptionPricePerRoom: priceValue,
      subscriptionGraceDays: graceValue,
      subscriptionWarnDaysBefore: warnValue,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
        <Settings2 className="mt-0.5 size-4 shrink-0" />
        <p>
          Cấu hình áp dụng cho toàn hệ thống: VAT trên hoá đơn tin đăng, phí quản
          lý mỗi phòng mỗi tháng, thời gian cảnh báo và ân hạn trước khi khoá tài
          khoản chủ trọ.
        </p>
      </div>

      {notice ? (
        <div className="flex items-center gap-2 rounded-lg bg-status-green-bg px-3 py-2 text-sm text-status-green-fg">
          <CheckCircle2 className="size-4" /> {notice}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
          {error}
        </div>
      ) : null}

      <div className="rounded-xl border border-border bg-card p-4 shadow-card">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-medium text-foreground">
              VAT tin đăng (%)
            </span>
            <input
              type="number"
              min={0}
              max={100}
              step={0.01}
              value={vatPercent}
              onChange={(event) => setVatPercent(event.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-foreground">
              Phí quản lý mỗi phòng (VND/tháng)
            </span>
            <input
              type="number"
              min={0}
              step={1000}
              value={pricePerRoom}
              onChange={(event) => setPricePerRoom(event.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-foreground">
              Cảnh báo trước (ngày)
            </span>
            <input
              type="number"
              min={0}
              max={30}
              step={1}
              value={warnDays}
              onChange={(event) => setWarnDays(event.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-foreground">
              Ân hạn sau hạn (ngày)
            </span>
            <input
              type="number"
              min={0}
              max={30}
              step={1}
              value={graceDays}
              onChange={(event) => setGraceDays(event.target.value)}
              className={inputClass}
            />
          </label>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            disabled={!valid || save.isPending}
            onClick={submit}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover disabled:opacity-60"
          >
            {save.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Lưu cấu hình
          </button>
        </div>
      </div>
    </div>
  );
}
