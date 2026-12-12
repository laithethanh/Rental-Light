"use client";

import { Dialog } from "@base-ui/react/dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { extractValidationIssues, getApiErrorMessage } from "@repo/api-client";
import {
  createRentalRequestSchema,
  type CreateRentalRequestInput,
} from "@repo/contracts";
import {
  Banknote,
  CalendarClock,
  Check,
  Clock,
  Landmark,
  Loader2,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Alert } from "@/components/feedback/alert";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  useCreateDeposit,
  useCreateRentalRequest,
} from "@/components/portal/lease/mutations";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

export type BookingIntent = "view" | "deposit";

export interface BookingRoom {
  id: number;
  roomNumber: string;
  priceRoom: string;
  depositAmount: string;
  status: string;
}

interface BookingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  room: BookingRoom;
  houseName: string;
  intent: BookingIntent;
  onIntentChange: (intent: BookingIntent) => void;
  available: boolean;
  depositAllowed: boolean;
  allowDirectPayment: boolean;
  allowPlatformPayment: boolean;
}

const REQUEST_FIELDS = [
  "appointmentDate",
  "quantityPeople",
  "expectedMoveInDate",
  "note",
] as const;

type RequestField = (typeof REQUEST_FIELDS)[number];

const isRequestField = (path: string): path is RequestField =>
  (REQUEST_FIELDS as readonly string[]).includes(path);

const PEOPLE_OPTIONS = Array.from({ length: 20 }, (_, index) => index + 1);

const inputClass =
  "h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60";

export function BookingSheet({
  open,
  onOpenChange,
  room,
  houseName,
  intent,
  onIntentChange,
  available,
  depositAllowed,
  allowDirectPayment,
  allowPlatformPayment,
}: BookingSheetProps) {
  const router = useRouter();
  const { toast } = useToast();
  const createRequest = useCreateRentalRequest();
  const createDeposit = useCreateDeposit();
  const [formError, setFormError] = useState<string | undefined>();
  const [depositError, setDepositError] = useState<string | undefined>();

  const form = useForm<
    z.input<typeof createRentalRequestSchema>,
    unknown,
    CreateRentalRequestInput
  >({
    resolver: zodResolver(createRentalRequestSchema),
    defaultValues: {
      appointmentDate: "",
      quantityPeople: 1,
      expectedMoveInDate: undefined,
      note: undefined,
    },
    mode: "onTouched",
  });
  const { errors } = form.formState;
  const quantityPeople = useWatch({
    control: form.control,
    name: "quantityPeople",
  });

  const closeAndReset = () => {
    form.reset();
    setFormError(undefined);
    setDepositError(undefined);
    onOpenChange(false);
  };

  const submitRequest = async (values: CreateRentalRequestInput) => {
    setFormError(undefined);

    try {
      await createRequest.mutateAsync({
        roomId: room.id,
        input: {
          appointmentDate: values.appointmentDate,
          quantityPeople: values.quantityPeople,
          expectedMoveInDate:
            values.expectedMoveInDate === null || values.expectedMoveInDate === ""
              ? undefined
              : values.expectedMoveInDate,
          note:
            values.note === null || values.note?.trim() === ""
              ? undefined
              : values.note?.trim(),
        },
      });

      toast({
        title: "Đã gửi yêu cầu xem phòng",
        description: "Chủ trọ sẽ phản hồi lịch hẹn trong thời gian sớm nhất.",
        variant: "success",
      });
      closeAndReset();
      router.push("/tai-khoan/yeu-cau-thue");
    } catch (error) {
      for (const issue of extractValidationIssues(error)) {
        if (isRequestField(issue.path)) {
          form.setError(issue.path, { message: issue.message });
        }
      }

      setFormError(getApiErrorMessage(error));
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void form.handleSubmit(submitRequest)(event);
  };

  const submitDeposit = async () => {
    setDepositError(undefined);

    try {
      await createDeposit.mutateAsync({ roomId: room.id });
      toast({
        title: "Đã giữ phòng cho bạn",
        description:
          "Hoàn tất thanh toán cọc trong thời hạn giữ phòng để không mất chỗ.",
        variant: "success",
      });
      closeAndReset();
      router.push("/tai-khoan/coc");
    } catch (error) {
      setDepositError(getApiErrorMessage(error));
    }
  };

  const depositDisabled = !available || !depositAllowed;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-dialog bg-surface-overlay backdrop-blur-sm" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-dialog max-h-[92dvh] overflow-y-auto rounded-t-2xl border border-border bg-surface-raised p-5 shadow-pop outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[90dvh] sm:w-[32rem] sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-h3 font-bold text-foreground">
                Đặt lịch & giữ phòng
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                Phòng {room.roomNumber} · {houseName}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Đóng"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>

          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-sunken px-3.5 py-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Giá thuê</p>
              <p className="text-sm font-bold text-foreground">
                {formatMoney(room.priceRoom, { unit: "tháng" })}
              </p>
            </div>
            <div className="h-9 w-px bg-border" aria-hidden />
            <div className="text-right">
              <p className="text-xs font-medium text-muted-foreground">Cọc giữ phòng</p>
              <p className="text-sm font-bold text-foreground">
                {formatMoney(room.depositAmount)}
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Chọn hình thức"
            className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
          >
            <button
              type="button"
              role="tab"
              id="booking-tab-view"
              aria-selected={intent === "view"}
              aria-controls="booking-panel-view"
              onClick={() => onIntentChange("view")}
              className={cn(
                "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                intent === "view"
                  ? "bg-surface-raised text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <CalendarClock className="size-4" aria-hidden />
              Đặt lịch xem
            </button>
            <button
              type="button"
              role="tab"
              id="booking-tab-deposit"
              aria-selected={intent === "deposit"}
              aria-controls="booking-panel-deposit"
              disabled={depositDisabled}
              onClick={() => onIntentChange("deposit")}
              className={cn(
                "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                intent === "deposit"
                  ? "bg-surface-raised text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Wallet className="size-4" aria-hidden />
              Đặt cọc giữ phòng
            </button>
          </div>

          {intent === "view" ? (
            <form
              role="tabpanel"
              id="booking-panel-view"
              aria-labelledby="booking-tab-view"
              onSubmit={onSubmit}
              noValidate
              className="mt-4 space-y-4"
            >
              {formError !== undefined && (
                <Alert variant="destructive" title="Không thể gửi yêu cầu">
                  {formError}
                </Alert>
              )}

              <div>
                <label
                  htmlFor="appointmentDate"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Ngày & giờ xem <span className="text-destructive">*</span>
                </label>
                <input
                  id="appointmentDate"
                  type="datetime-local"
                  className={inputClass}
                  aria-invalid={errors.appointmentDate !== undefined}
                  {...form.register("appointmentDate")}
                />
                {errors.appointmentDate?.message !== undefined && (
                  <p className="mt-1.5 text-xs text-destructive">
                    {errors.appointmentDate.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="quantityPeople"
                    className="mb-1.5 block text-sm font-medium text-foreground"
                  >
                    Số người <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <Users
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden
                    />
                    <Select
                      id="quantityPeople"
                      value={String(quantityPeople ?? 1)}
                      onValueChange={(value) =>
                        form.setValue("quantityPeople", Number(value), {
                          shouldDirty: true,
                          shouldTouch: true,
                          shouldValidate: true,
                        })
                      }
                      size="lg"
                      aria-invalid={errors.quantityPeople !== undefined}
                      className="bg-background pl-9"
                      options={PEOPLE_OPTIONS.map((count) => ({
                        value: String(count),
                        label: `${count} người`,
                      }))}
                    />
                  </div>
                  {errors.quantityPeople?.message !== undefined && (
                    <p className="mt-1.5 text-xs text-destructive">
                      {errors.quantityPeople.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="expectedMoveInDate"
                    className="mb-1.5 block text-sm font-medium text-foreground"
                  >
                    Dự kiến dọn vào
                  </label>
                  <input
                    id="expectedMoveInDate"
                    type="date"
                    className={inputClass}
                    aria-invalid={errors.expectedMoveInDate !== undefined}
                    {...form.register("expectedMoveInDate")}
                  />
                  {errors.expectedMoveInDate?.message !== undefined && (
                    <p className="mt-1.5 text-xs text-destructive">
                      {errors.expectedMoveInDate.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="note"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Ghi chú
                </label>
                <textarea
                  id="note"
                  rows={3}
                  placeholder="Ví dụ: mình muốn xem phòng vào buổi chiều, có thể dọn vào đầu tháng sau…"
                  className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                  aria-invalid={errors.note !== undefined}
                  {...form.register("note")}
                />
                {errors.note?.message !== undefined && (
                  <p className="mt-1.5 text-xs text-destructive">
                    {errors.note.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                className="h-11 w-full"
                disabled={createRequest.isPending}
              >
                {createRequest.isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <CalendarClock className="size-4" aria-hidden />
                )}
                Gửi yêu cầu xem phòng
              </Button>

              <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck
                  className="mt-0.5 size-4 shrink-0 text-status-green-fg"
                  aria-hidden
                />
                Đặt lịch xem hoàn toàn miễn phí. Bạn chưa bị trừ bất kỳ khoản
                tiền nào.
              </p>
            </form>
          ) : (
            <div
              role="tabpanel"
              id="booking-panel-deposit"
              aria-labelledby="booking-tab-deposit"
              className="mt-4 space-y-4"
            >
              {!available ? (
                <Alert variant="warning" title="Phòng hiện không còn trống">
                  Bạn vẫn có thể đặt lịch xem phòng, hoặc chọn phòng khác đang
                  trống.
                </Alert>
              ) : !depositAllowed ? (
                <Alert variant="warning" title="Chủ trọ chưa mở đặt cọc trực tuyến">
                  Toà nhà này hiện chưa nhận đặt cọc qua hệ thống. Bạn có thể liên
                  hệ chủ trọ hoặc đặt lịch xem trước.
                </Alert>
              ) : (
                <Alert variant="info" title="Cách thức đặt cọc">
                  Đặt cọc sẽ giữ phòng cho bạn ngay lập tức. Bạn thanh toán bằng
                  chuyển khoản trực tiếp cho chủ trọ trong thời hạn giữ phòng.
                </Alert>
              )}

              {depositError !== undefined && (
                <Alert variant="destructive" title="Không thể đặt cọc">
                  {depositError}
                </Alert>
              )}

              <div className="rounded-xl border border-border bg-surface-sunken p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Tiền cọc giữ phòng
                </p>
                <p className="mt-1 text-2xl font-extrabold tracking-tight text-foreground">
                  {formatMoney(room.depositAmount)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Số tiền này được giữ theo chính sách của chủ trọ và quyết toán khi
                  ký hợp đồng.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-surface-raised p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Hình thức thanh toán
                </p>
                <ul className="mt-2 space-y-2 text-sm">
                  {allowDirectPayment && (
                    <li className="flex items-center gap-2.5 text-foreground">
                      <span
                        className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border-2 border-primary"
                        aria-hidden
                      >
                        <span className="size-2 rounded-full bg-primary" />
                      </span>
                      Chuyển khoản cho chủ trọ
                    </li>
                  )}
                  {allowPlatformPayment && (
                    <li className="flex items-start gap-2.5 text-muted-foreground">
                      <Clock
                        className="mt-0.5 size-4 shrink-0 text-status-yellow-fg"
                        aria-hidden
                      />
                      <span>
                        Thanh toán qua nền tảng{" "}
                        <span className="text-xs font-semibold text-status-yellow-fg">
                          (đang hoàn thiện)
                        </span>
                      </span>
                    </li>
                  )}
                  {!allowDirectPayment && !allowPlatformPayment && (
                    <li className="text-muted-foreground">
                      Chủ trọ chưa cấu hình hình thức thanh toán trực tuyến.
                    </li>
                  )}
                </ul>
                {!allowDirectPayment && allowPlatformPayment && (
                  <p className="mt-2.5 text-xs text-muted-foreground">
                    Thanh toán qua nền tảng đang được hoàn thiện. Bạn vẫn có thể
                    giữ phòng và liên hệ chủ trọ để hoàn tất thanh toán cọc.
                  </p>
                )}
              </div>

              <ul className="space-y-2.5 text-sm text-muted-foreground">
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 size-4 shrink-0 text-status-green-fg"
                    aria-hidden
                  />
                  Phòng được giữ riêng cho bạn, không ai khác đặt cọc được.
                </li>
                <li className="flex items-start gap-2.5">
                  <Clock
                    className="mt-0.5 size-4 shrink-0 text-status-yellow-fg"
                    aria-hidden
                  />
                  Thanh toán trong thời hạn giữ phòng; quá hạn hệ thống tự huỷ cọc.
                </li>
                <li className="flex items-start gap-2.5">
                  <Landmark
                    className="mt-0.5 size-4 shrink-0 text-status-indigo-fg"
                    aria-hidden
                  />
                  Thanh toán bằng chuyển khoản trực tiếp, có mã QR và nội dung
                  chuyển khoản ở bước tiếp theo.
                </li>
                <li className="flex items-start gap-2.5">
                  <Banknote
                    className="mt-0.5 size-4 shrink-0 text-status-green-fg"
                    aria-hidden
                  />
                  Hoàn cọc theo chính sách của chủ trọ nếu không tiếp tục ký hợp
                  đồng.
                </li>
              </ul>

              <Button
                type="button"
                className="h-11 w-full"
                onClick={submitDeposit}
                disabled={depositDisabled || createDeposit.isPending}
              >
                {createDeposit.isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Wallet className="size-4" aria-hidden />
                )}
                Đặt cọc giữ phòng
              </Button>

              <p className="text-center text-xs text-muted-foreground">
                Bạn chưa bị trừ tiền ở bước này.
              </p>
            </div>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
