"use client";

import {
  ArrowLeft,
  CalendarDays,
  Clock,
  Loader2,
  LogOut,
  MapPin,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import type { MoveOutRequest } from "@repo/types";
import { getApiErrorMessage, toApiError } from "@repo/api-client";
import { StatusBadge } from "@/components/data/status-badge";
import { EmptyState } from "@/components/data/empty-state";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { Alert } from "@/components/feedback/alert";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { PageHeader } from "@/components/layout/page-header";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useSession } from "@/hooks/use-session";
import { formatDate, formatDateTime } from "@/lib/format";
import { getActionErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { createMoveOutRequestSchema } from "@/lib/validation";
import { useCancelMoveOutRequest, useCreateMoveOutRequest } from "./mutations";
import {
  useActiveContractsForMoveOut,
  useMoveOutRequests,
} from "./queries";
import { SettlementCard } from "./settlement-card";

interface MoveOutPageProps {
  initialContractId?: number;
}

interface FormErrors {
  date?: string;
  reason?: string;
  form?: string;
}

const ACTIVE_STATUSES: MoveOutRequest["status"][] = ["pending", "approved"];

const isActiveRequest = (request: MoveOutRequest): boolean =>
  ACTIVE_STATUSES.includes(request.status);

const addDaysDateOnly = (value: string, days: number): string => {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

function SectionPanel({
  id,
  title,
  description,
  action,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h2
            id={`${id}-title`}
            className="text-h3 font-bold text-foreground"
          >
            {title}
          </h2>
          {description !== undefined && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {action}
      </div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

export function MoveOutPage({ initialContractId }: MoveOutPageProps) {
  const { user } = useSession();
  const { toast } = useToast();

  const contractsQuery = useActiveContractsForMoveOut();
  const contracts = useMemo(
    () => contractsQuery.data ?? [],
    [contractsQuery.data],
  );

  const [selectedId, setSelectedId] = useState<number | null>(
    initialContractId ?? null,
  );
  const effectiveId = useMemo(() => {
    if (
      selectedId !== null &&
      contracts.some((contract) => contract.id === selectedId)
    ) {
      return selectedId;
    }

    return contracts[0]?.id ?? null;
  }, [contracts, selectedId]);

  const selectedContract =
    contracts.find((contract) => contract.id === effectiveId) ?? null;

  const requestsQuery = useMoveOutRequests(effectiveId);
  const createMutation = useCreateMoveOutRequest(effectiveId ?? 0);
  const cancelMutation = useCancelMoveOutRequest(effectiveId ?? 0);

  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [cancelTarget, setCancelTarget] = useState<MoveOutRequest | null>(null);

  const requests = requestsQuery.data ?? [];
  const activeRequest = requests.find(isActiveRequest) ?? null;
  const hasActiveRequest = activeRequest !== null;
  const formLocked = hasActiveRequest || requestsQuery.isPending;

  const today = new Date().toLocaleDateString("en-CA");
  const contractStart =
    selectedContract !== null ? selectedContract.startDate.slice(0, 10) : today;
  const noticeDays = Math.max(0, selectedContract?.noticeDays ?? 30);
  const earliestMoveOutDate = addDaysDateOnly(today, noticeDays);
  const minDate =
    contractStart > earliestMoveOutDate ? contractStart : earliestMoveOutDate;
  const moveOutDateError = `Ngày trả phòng phải cách hôm nay ít nhất ${noticeDays} ngày báo trước (từ ${formatDate(earliestMoveOutDate)}).`;

  const handleSelect = (id: number) => {
    setSelectedId(id);
    setDate("");
    setReason("");
    setErrors({});
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (selectedContract === null || formLocked || createMutation.isPending) {
      return;
    }

    const next: FormErrors = {};
    const trimmedReason = reason.trim();

    if (date === "") {
      next.date = "Vui lòng chọn ngày dự kiến trả phòng.";
    } else if (date < today) {
      next.date = "Ngày trả phòng không được trước hôm nay.";
    } else if (date < contractStart) {
      next.date = "Ngày trả phòng phải từ ngày bắt đầu hợp đồng trở đi.";
    } else if (date < earliestMoveOutDate) {
      next.date = moveOutDateError;
    }

    const parsed = createMoveOutRequestSchema.safeParse({
      expectedMoveOutDate: date,
      reason: trimmedReason === "" ? null : trimmedReason,
    });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "expectedMoveOutDate") {
          next.date ??= issue.message;
        } else if (issue.path[0] === "reason") {
          next.reason ??= issue.message;
        }
      }
    }

    if (next.date !== undefined || next.reason !== undefined) {
      setErrors(next);
      return;
    }

    setErrors({});

    try {
      await createMutation.mutateAsync({
        expectedMoveOutDate: date,
        reason: trimmedReason === "" ? undefined : trimmedReason,
      });

      setDate("");
      setReason("");
      toast({
        title: "Đã gửi yêu cầu trả phòng",
        description: "Chủ nhà sẽ xem và phản hồi yêu cầu của bạn.",
        variant: "success",
      });
    } catch (error) {
      const code = toApiError(error).code;

      if (code === "MOVE_OUT_DATE_INVALID") {
        setErrors({ date: moveOutDateError });
        return;
      }

      if (code === "MOVE_OUT_REQUEST_EXISTS") {
        setErrors({
          form: "Bạn đã có yêu cầu trả phòng đang xử lý cho hợp đồng này.",
        });
        void requestsQuery.refetch();
        return;
      }

      const message = getActionErrorMessage(
        error,
        "Không thể gửi yêu cầu trả phòng",
        "hợp đồng",
      );

      setErrors({ form: message });
      toast({
        title: "Không gửi được yêu cầu",
        description: message,
        variant: "error",
      });
    }
  };

  const handleConfirmCancel = async () => {
    if (cancelTarget === null) {
      return;
    }

    try {
      await cancelMutation.mutateAsync(cancelTarget.id);
      setCancelTarget(null);
      toast({
        title: "Đã huỷ yêu cầu",
        description: "Bạn có thể gửi yêu cầu trả phòng mới.",
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Không huỷ được yêu cầu",
        description: getActionErrorMessage(
          error,
          "Không thể huỷ yêu cầu trả phòng",
          "yêu cầu trả phòng",
        ),
        variant: "error",
      });
    }
  };

  if (contractsQuery.isPending) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Trả phòng"
          description="Gửi yêu cầu trả phòng và theo dõi quyết toán của bạn."
        />
        <div aria-hidden className="space-y-4">
          <SkeletonCard variant="row" />
          <SkeletonCard variant="row" />
        </div>
      </div>
    );
  }

  if (contractsQuery.isError) {
    return (
      <div className="space-y-5">
        <PageHeader title="Trả phòng" />
        <Alert variant="destructive" title="Không tải được hợp đồng">
          <p>{getApiErrorMessage(contractsQuery.error)}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              void contractsQuery.refetch();
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </Button>
        </Alert>
      </div>
    );
  }

  if (contracts.length === 0) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Trả phòng"
          description="Gửi yêu cầu trả phòng và theo dõi quyết toán của bạn."
        />
        <EmptyState
          icon={<LogOut className="size-6" aria-hidden />}
          title="Bạn không thể gửi yêu cầu trả phòng"
          description="Chỉ người đứng tên hợp đồng (người đại diện) đang có hợp đồng còn hiệu lực mới có thể gửi yêu cầu trả phòng. Nếu bạn ở ghép, hãy nhờ người đại diện gửi yêu cầu."
          action={
            <Button
              nativeButton={false}
              render={<Link href="/tai-khoan/hop-dong" />}
              className="gap-1.5"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Xem hợp đồng của tôi
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Trả phòng"
        description="Gửi yêu cầu trả phòng, theo dõi trạng thái và xem quyết toán sau khi bàn giao."
      />

      <section
        aria-label="Hợp đồng đang hiệu lực"
        className="rounded-2xl border border-border bg-surface-raised p-4 shadow-card sm:p-5"
      >
        {contracts.length > 1 ? (
          <div className="space-y-1.5">
            <label
              htmlFor="move-out-contract"
              className="text-sm font-medium text-foreground"
            >
              Hợp đồng
            </label>
            <Select
              id="move-out-contract"
              value={effectiveId === null ? "" : String(effectiveId)}
              onValueChange={(value) => handleSelect(Number(value))}
              options={contracts.map((contract) => ({
                value: String(contract.id),
                label: `${contract.contractCode} · Phòng ${contract.room.roomNumber} — ${contract.room.house.name}`,
              }))}
            />
          </div>
        ) : (
          selectedContract !== null && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-status-green-bg text-status-green-fg">
                <ShieldCheck className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-foreground">
                  Phòng {selectedContract.room.roomNumber} —{" "}
                  {selectedContract.room.house.name}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="size-3.5 shrink-0" aria-hidden />
                  Hợp đồng đang hiệu lực · Hết hạn{" "}
                  {formatDate(selectedContract.endDate)}
                </p>
              </div>
              <Button
                nativeButton={false}
                variant="outline"
                size="sm"
                render={
                  <Link href={`/tai-khoan/hop-dong/${selectedContract.id}`} />
                }
              >
                Xem hợp đồng
              </Button>
            </div>
          )
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="min-w-0 space-y-4">
          <SectionPanel
            id="move-out-form"
            title="Gửi yêu cầu mới"
            description="Chọn ngày bạn dự kiến trả phòng và cho chủ nhà biết lý do nếu cần."
          >
            {hasActiveRequest && activeRequest !== null && (
              <Alert
                variant="warning"
                title="Bạn đã có yêu cầu đang xử lý"
                className="mb-4"
              >
                <p className="flex flex-wrap items-center gap-2">
                  <span>
                    Yêu cầu trả phòng dự kiến{" "}
                    {formatDate(activeRequest.expectedMoveOutDate)} đang được
                    xử lý.
                  </span>
                  <StatusBadge
                    domain="move_out"
                    status={activeRequest.status}
                  />
                </p>
                <p>Huỷ yêu cầu hiện tại nếu bạn muốn gửi yêu cầu khác.</p>
              </Alert>
            )}

            {errors.form !== undefined && (
              <Alert
                variant="destructive"
                title="Không gửi được yêu cầu"
                className="mb-4"
              >
                {errors.form}
              </Alert>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="space-y-2">
                <label
                  htmlFor="move-out-date"
                  className="text-sm font-medium text-foreground"
                >
                  Ngày dự kiến trả phòng{" "}
                  <span className="text-destructive">*</span>
                </label>
                <input
                  id="move-out-date"
                  type="date"
                  value={date}
                  min={minDate}
                  disabled={formLocked || createMutation.isPending}
                  onChange={(event) => {
                    setDate(event.target.value);

                    if (errors.date !== undefined) {
                      setErrors((previous) => ({
                        ...previous,
                        date: undefined,
                      }));
                    }
                  }}
                  aria-invalid={errors.date !== undefined}
                  aria-describedby={
                    errors.date !== undefined
                      ? "move-out-date-error"
                      : "move-out-date-hint"
                  }
                  className={cn(
                    "h-11 w-full rounded-xl border border-border bg-surface-raised px-3.5 text-sm text-foreground shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60",
                    errors.date !== undefined &&
                      "border-destructive focus-visible:ring-destructive/30",
                  )}
                />
                {errors.date !== undefined ? (
                  <p
                    id="move-out-date-error"
                    role="alert"
                    className="text-xs text-destructive"
                  >
                    {errors.date}
                  </p>
                ) : (
                  <p
                    id="move-out-date-hint"
                    className="flex items-center gap-1.5 text-xs text-muted-foreground"
                  >
                    <Clock className="size-3.5 shrink-0" aria-hidden />
                    Phải báo trước ít nhất {noticeDays} ngày (từ{" "}
                    {formatDate(earliestMoveOutDate)}).
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="move-out-reason"
                  className="text-sm font-medium text-foreground"
                >
                  Lý do trả phòng
                </label>
                <textarea
                  id="move-out-reason"
                  value={reason}
                  rows={4}
                  maxLength={500}
                  disabled={formLocked || createMutation.isPending}
                  onChange={(event) => {
                    setReason(event.target.value);

                    if (errors.reason !== undefined) {
                      setErrors((previous) => ({
                        ...previous,
                        reason: undefined,
                      }));
                    }
                  }}
                  aria-invalid={errors.reason !== undefined}
                  aria-describedby={
                    errors.reason !== undefined
                      ? "move-out-reason-error"
                      : undefined
                  }
                  placeholder="Ví dụ: Tôi chuyển công tác, cần trả phòng trước hạn…"
                  className={cn(
                    "w-full resize-y rounded-xl border border-border bg-surface-raised px-3.5 py-3 text-sm text-foreground shadow-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60",
                    errors.reason !== undefined &&
                      "border-destructive focus-visible:ring-destructive/30",
                  )}
                />
                <div className="flex items-center justify-between gap-3">
                  {errors.reason !== undefined ? (
                    <p
                      id="move-out-reason-error"
                      role="alert"
                      className="text-xs text-destructive"
                    >
                      {errors.reason}
                    </p>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Không bắt buộc
                    </span>
                  )}
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {reason.length}/500
                  </span>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  Yêu cầu sẽ được gửi tới chủ nhà để duyệt.
                </p>
                <Button
                  type="submit"
                  size="lg"
                  className="h-11 gap-1.5"
                  disabled={
                    formLocked ||
                    createMutation.isPending ||
                    selectedContract === null
                  }
                >
                  {createMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <Send className="size-4" aria-hidden />
                  )}
                  Gửi yêu cầu
                </Button>
              </div>
            </form>
          </SectionPanel>

          <SectionPanel
            id="move-out-history"
            title="Lịch sử yêu cầu"
            action={
              requests.length > 0 ? (
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground">
                  {requests.length}
                </span>
              ) : undefined
            }
          >
            {requestsQuery.isPending ? (
              <div aria-hidden className="space-y-3">
                {[0, 1].map((row) => (
                  <div
                    key={row}
                    className="space-y-2 rounded-xl border border-border p-3"
                  >
                    <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
                    <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
                  </div>
                ))}
              </div>
            ) : requestsQuery.isError ? (
              <Alert variant="destructive" title="Không tải được yêu cầu">
                <p>{getApiErrorMessage(requestsQuery.error)}</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    void requestsQuery.refetch();
                  }}
                >
                  <RefreshCw className="size-3.5" aria-hidden />
                  Thử lại
                </Button>
              </Alert>
            ) : requests.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">
                Chưa có yêu cầu trả phòng nào cho hợp đồng này.
              </p>
            ) : (
              <ul className="divide-y divide-border/70">
                {requests.map((request) => {
                  const canCancel =
                    isActiveRequest(request) && user?.id === request.requestedBy;

                  return (
                    <li key={request.id} className="space-y-2 py-3.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                          <CalendarDays
                            className="size-4 text-muted-foreground"
                            aria-hidden
                          />
                          Trả phòng{" "}
                          {formatDate(request.expectedMoveOutDate)}
                        </p>
                        <StatusBadge
                          domain="move_out"
                          status={request.status}
                          withDot
                        />
                      </div>

                      <p className="text-xs text-muted-foreground">
                        Gửi lúc {formatDateTime(request.createdAt)}
                        {request.handledAt !== null &&
                          ` · Xử lý ${formatDateTime(request.handledAt)}`}
                      </p>

                      {request.reason !== null && request.reason.trim() !== "" && (
                        <p className="text-sm text-foreground">
                          <span className="font-medium text-muted-foreground">
                            Lý do:{" "}
                          </span>
                          {request.reason}
                        </p>
                      )}

                      {request.status === "rejected" &&
                        request.rejectReason !== null &&
                        request.rejectReason.trim() !== "" && (
                          <p className="rounded-lg bg-status-red-bg px-3 py-2 text-xs text-status-red-fg">
                            <span className="font-semibold">
                              Lý do từ chối:{" "}
                            </span>
                            {request.rejectReason}
                          </p>
                        )}

                      {canCancel && (
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-1.5"
                            disabled={cancelMutation.isPending}
                            onClick={() => setCancelTarget(request)}
                          >
                            <X className="size-3.5" aria-hidden />
                            Huỷ yêu cầu
                          </Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionPanel>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-24">
          <SettlementCard contractId={effectiveId} />
          <p className="px-1 text-xs text-muted-foreground">
            Quyết toán do chủ nhà lập sau khi bạn trả phòng. Nếu còn khoản phải
            trả, bạn sẽ nhận được hóa đơn tương ứng.
          </p>
        </aside>
      </div>

      <ConfirmDialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open && !cancelMutation.isPending) {
            setCancelTarget(null);
          }
        }}
        title="Huỷ yêu cầu trả phòng?"
        description={
          cancelTarget !== null
            ? `Yêu cầu trả phòng dự kiến ${formatDate(
                cancelTarget.expectedMoveOutDate,
              )} sẽ bị huỷ. Bạn có thể gửi yêu cầu mới sau đó.`
            : undefined
        }
        confirmLabel="Huỷ yêu cầu"
        cancelLabel="Giữ lại"
        destructive
        loading={cancelMutation.isPending}
        onConfirm={() => {
          void handleConfirmCancel();
        }}
      />
    </div>
  );
}
