"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Loader2, Mail, Phone, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { getActionErrorMessage } from "@/lib/errors";
import { DevOtpHint } from "@repo/ui";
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
  onClose: () => void;
  onConfirmed: () => void;
}

const fieldBase =
  "h-10 w-full rounded-lg border bg-surface-raised px-3 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60";

const fieldNormal =
  "border-border focus-visible:border-ring focus-visible:ring-ring/40";

const fieldError =
  "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/30";

type FieldErrors = {
  target?: string;
  currentPassword?: string;
  otpCode?: string;
  form?: string;
};

export function ContactChangeDialog({
  channel,
  onClose,
  onConfirmed,
}: ContactChangeDialogProps) {
  const { toast } = useToast();
  const requestChange = useRequestContactChange();
  const confirmChange = useConfirmContactChange();

  const [step, setStep] = useState<"request" | "confirm">("request");
  const [target, setTarget] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [resendIn, setResendIn] = useState(0);

  const isSms = channel === "sms";
  const busy = requestChange.isPending || confirmChange.isPending;

  const clearFieldError = (field: keyof FieldErrors) => {
    setErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }

      const next = { ...current };
      delete next[field];

      return next;
    });
  };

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
      const next: FieldErrors = {};

      for (const issue of parsed.error.issues) {
        const field = issue.path[0];

        if (field === "target") {
          next.target ??= issue.message;
        } else if (field === "currentPassword") {
          next.currentPassword ??= issue.message;
        }
      }

      setErrors(next);

      return;
    }

    setErrors({});

    try {
      const result = await requestChange.mutateAsync(parsed.data);
      setDevCode(result.devCode);
      setOtpCode(result.devCode ?? "");
      setStep("confirm");
      setErrors({});
      setResendIn(60);
      toast({
        title: "Đã gửi mã xác thực",
        description: `Kiểm tra ${isSms ? "tin nhắn SMS" : "hộp thư email"} để lấy mã OTP.`,
        variant: "success",
      });
    } catch (requestError) {
      setErrors({
        form: getActionErrorMessage(
          requestError,
          "Không thể gửi mã xác thực",
          "thông tin liên hệ",
        ),
      });
    }
  };

  const handleResend = async () => {
    try {
      const result = await requestChange.mutateAsync({
        channel,
        target: target.trim(),
        currentPassword,
      });
      setDevCode(result.devCode);
      setOtpCode(result.devCode ?? "");
      setResendIn(60);
      toast({ title: "Đã gửi lại mã xác thực", variant: "success" });
    } catch (resendError) {
      toast({
        title: "Không gửi lại được mã",
        description: getActionErrorMessage(
          resendError,
          "Không thể gửi lại mã xác thực",
          "thông tin liên hệ",
        ),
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
      const next: FieldErrors = {};

      for (const issue of parsed.error.issues) {
        const field = issue.path[0];

        if (field === "otpCode") {
          next.otpCode ??= issue.message;
        } else if (field === "target") {
          next.target ??= issue.message;
        }
      }

      setErrors(next);

      return;
    }

    setErrors({});

    try {
      await confirmChange.mutateAsync(parsed.data);
      toast({
        title: isSms ? "Đã cập nhật số điện thoại" : "Đã cập nhật email",
        variant: "success",
      });
      onConfirmed();
      onClose();
    } catch (confirmError) {
      setErrors({
        form: getActionErrorMessage(
          confirmError,
          "Không thể cập nhật thông tin liên hệ",
          "thông tin liên hệ",
        ),
      });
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
                    clearFieldError("target");
                  }}
                  autoComplete={isSms ? "tel" : "email"}
                  placeholder={isSms ? "0912345678" : "ban@example.com"}
                  aria-invalid={errors.target !== undefined}
                  aria-describedby={
                    errors.target !== undefined ? "contact-target-error" : undefined
                  }
                  className={cn(
                    fieldBase,
                    errors.target !== undefined ? fieldError : fieldNormal,
                  )}
                />
                {errors.target !== undefined && (
                  <p
                    id="contact-target-error"
                    role="alert"
                    className="text-xs text-destructive"
                  >
                    {errors.target}
                  </p>
                )}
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
                    clearFieldError("currentPassword");
                  }}
                  autoComplete="current-password"
                  aria-invalid={errors.currentPassword !== undefined}
                  aria-describedby={
                    errors.currentPassword !== undefined
                      ? "contact-password-error"
                      : undefined
                  }
                  className={cn(
                    fieldBase,
                    errors.currentPassword !== undefined ? fieldError : fieldNormal,
                  )}
                />
                {errors.currentPassword !== undefined && (
                  <p
                    id="contact-password-error"
                    role="alert"
                    className="text-xs text-destructive"
                  >
                    {errors.currentPassword}
                  </p>
                )}
              </div>

              {errors.form !== undefined && (
                <p role="alert" className="text-xs text-destructive">
                  {errors.form}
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
                    clearFieldError("otpCode");
                  }}
                  maxLength={6}
                  placeholder="______"
                  aria-invalid={errors.otpCode !== undefined}
                  aria-describedby={
                    errors.otpCode !== undefined ? "contact-otp-error" : undefined
                  }
                  className={cn(
                    fieldBase,
                    "text-center text-lg font-semibold tracking-[0.4em]",
                    errors.otpCode !== undefined ? fieldError : fieldNormal,
                  )}
                />
                {devCode ? <DevOtpHint code={devCode} className="mt-2" /> : null}
                {errors.otpCode !== undefined && (
                  <p
                    id="contact-otp-error"
                    role="alert"
                    className="text-xs text-destructive"
                  >
                    {errors.otpCode}
                  </p>
                )}
              </div>

              {errors.form !== undefined && (
                <p role="alert" className="text-xs text-destructive">
                  {errors.form}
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
                      setDevCode(undefined);
                      setErrors({});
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
