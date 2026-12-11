"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Loader2, Mail, Phone, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { getApiErrorMessage } from "@repo/api-client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers/toast-provider";
import {
  contactChangeConfirmSchema,
  contactChangeRequestSchema,
} from "@/lib/validation";
import { cn } from "@/lib/utils";
import {
  useConfirmContactChange,
  useRequestContactChange,
} from "./mutations";

interface ContactChangeDialogProps {
  channel: "sms" | "email";
  currentValue: string;
  onClose: () => void;
  onConfirmed: () => void;
}

const fieldClass =
  "h-10 w-full rounded-lg border border-border bg-surface-raised px-3 text-sm text-foreground transition-colors hover:bg-muted focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60";

export function ContactChangeDialog({
  channel,
  currentValue,
  onClose,
  onConfirmed,
}: ContactChangeDialogProps) {
  const { toast } = useToast();
  const requestChange = useRequestContactChange();
  const confirmChange = useConfirmContactChange();

  const [step, setStep] = useState<"request" | "confirm">("request");
  const [target, setTarget] = useState(currentValue);
  const [currentPassword, setCurrentPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [resendIn, setResendIn] = useState(0);

  const isSms = channel === "sms";
  const busy = requestChange.isPending || confirmChange.isPending;

  useEffect(() => {
    if (step !== "confirm" || resendIn <= 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      setResendIn((value) => Math.max(0, value - 1));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [step, resendIn]);

  const handleRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = contactChangeRequestSchema.safeParse({
      channel,
      target: target.trim(),
      currentPassword,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Thông tin không hợp lệ.");
      return;
    }

    setError(undefined);

    try {
      await requestChange.mutateAsync(parsed.data);
      setStep("confirm");
      setResendIn(60);
      toast({
        title: "Đã gửi mã xác thực",
        description: `Kiểm tra ${isSms ? "tin nhắn SMS" : "hộp thư email"} để lấy mã OTP.`,
        variant: "success",
      });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    }
  };

  const handleResend = async () => {
    try {
      await requestChange.mutateAsync({
        channel,
        target: target.trim(),
        currentPassword,
      });
      setResendIn(60);
      toast({ title: "Đã gửi lại mã xác thực", variant: "success" });
    } catch (resendError) {
      toast({
        title: "Không gửi lại được mã",
        description: getApiErrorMessage(resendError),
        variant: "error",
      });
    }
  };

  const handleConfirm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = contactChangeConfirmSchema.safeParse({
      channel,
      target: target.trim(),
      otpCode: otpCode.trim(),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Mã xác thực không hợp lệ.");
      return;
    }

    setError(undefined);

    try {
      await confirmChange.mutateAsync(parsed.data);
      toast({
        title: isSms ? "Đã cập nhật số điện thoại" : "Đã cập nhật email",
        variant: "success",
      });
      onConfirmed();
      onClose();
    } catch (confirmError) {
      setError(getApiErrorMessage(confirmError));
    }
  };

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-dialog bg-surface-overlay backdrop-blur-sm" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-dialog max-h-[92dvh] overflow-y-auto rounded-t-2xl border border-border bg-surface-raised p-5 shadow-pop outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[88dvh] sm:w-[28rem] sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-h3 font-bold text-foreground">
                {isSms ? "Đổi số điện thoại" : "Đổi địa chỉ email"}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                {step === "request"
                  ? "Xác nhận mật khẩu để nhận mã OTP tới thông tin mới."
                  : `Nhập mã OTP đã gửi tới ${target}.`}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Đóng"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>

          {step === "request" ? (
            <form onSubmit={handleRequest} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="contact-target"
                  className="flex items-center gap-1.5 text-sm font-medium text-foreground"
                >
                  {isSms ? (
                    <Phone className="size-4" aria-hidden />
                  ) : (
                    <Mail className="size-4" aria-hidden />
                  )}
                  {isSms ? "Số điện thoại mới" : "Email mới"}
                </label>
                <input
                  id="contact-target"
                  type={isSms ? "tel" : "email"}
                  value={target}
                  onChange={(event) => {
                    setTarget(event.target.value);

                    if (error !== undefined) {
                      setError(undefined);
                    }
                  }}
                  autoComplete={isSms ? "tel" : "email"}
                  placeholder={isSms ? "0912345678" : "ban@example.com"}
                  aria-invalid={error !== undefined}
                  className={cn(
                    fieldClass,
                    error !== undefined &&
                      "border-destructive focus-visible:ring-destructive/30",
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="contact-password"
                  className="text-sm font-medium text-foreground"
                >
                  Mật khẩu hiện tại
                </label>
                <input
                  id="contact-password"
                  type="password"
                  value={currentPassword}
                  onChange={(event) => {
                    setCurrentPassword(event.target.value);

                    if (error !== undefined) {
                      setError(undefined);
                    }
                  }}
                  autoComplete="current-password"
                  aria-invalid={error !== undefined}
                  className={cn(
                    fieldClass,
                    error !== undefined &&
                      "border-destructive focus-visible:ring-destructive/30",
                  )}
                />
              </div>

              {error !== undefined && (
                <p role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Dialog.Close render={<Button variant="outline" type="button" />}>
                  Hủy
                </Dialog.Close>
                <Button type="submit" disabled={busy}>
                  {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  Gửi mã xác thực
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleConfirm} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="contact-otp"
                  className="text-sm font-medium text-foreground"
                >
                  Mã OTP
                </label>
                <input
                  id="contact-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otpCode}
                  onChange={(event) => {
                    setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6));

                    if (error !== undefined) {
                      setError(undefined);
                    }
                  }}
                  maxLength={6}
                  placeholder="______"
                  aria-invalid={error !== undefined}
                  className={cn(
                    fieldClass,
                    "text-center text-lg font-semibold tracking-[0.4em]",
                    error !== undefined &&
                      "border-destructive focus-visible:ring-destructive/30",
                  )}
                />
              </div>

              {error !== undefined && (
                <p role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void handleResend();
                  }}
                  disabled={resendIn > 0 || requestChange.isPending}
                  className="text-xs font-semibold text-primary transition-colors hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
                >
                  {resendIn > 0 ? `Gửi lại sau ${resendIn}s` : "Gửi lại mã"}
                </button>

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setStep("request");
                      setOtpCode("");
                      setError(undefined);
                    }}
                    disabled={confirmChange.isPending}
                  >
                    Quay lại
                  </Button>
                  <Button type="submit" disabled={busy}>
                    {confirmChange.isPending && (
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    )}
                    Xác nhận
                  </Button>
                </div>
              </div>
            </form>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
