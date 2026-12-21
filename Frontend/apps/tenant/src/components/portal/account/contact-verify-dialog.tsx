"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Loader2, Mail, Phone, ShieldCheck, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { getActionErrorMessage } from "@/lib/errors";
import { DevOtpHint } from "@repo/ui";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers/toast-provider";
import { useSession } from "@/hooks/use-session";
import {
  contactVerifyConfirmSchema,
  contactVerifyRequestSchema,
} from "@/lib/validation";
import { cn } from "@/lib/utils";
import { useConfirmContactVerify, useRequestContactVerify } from "./mutations";

interface ContactVerifyDialogProps {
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

type PendingRequest = {
  target?: string;
  currentPassword?: string;
};

export function ContactVerifyDialog({
  channel,
  onClose,
  onConfirmed,
}: ContactVerifyDialogProps) {
  const { toast } = useToast();
  const { user } = useSession();
  const requestVerify = useRequestContactVerify();
  const confirmVerify = useConfirmContactVerify();

  const isSms = channel === "sms";
  const currentTarget = (isSms ? user?.phone : user?.email) ?? "";

  const [step, setStep] = useState<"request" | "confirm">("request");
  const [target, setTarget] = useState(currentTarget);
  const [currentPassword, setCurrentPassword] = useState("");
  const [pendingRequest, setPendingRequest] = useState<PendingRequest | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [resendIn, setResendIn] = useState(0);

  const busy = requestVerify.isPending || confirmVerify.isPending;
  const targetChanged = target.trim() !== currentTarget;
  const pendingTarget = pendingRequest?.target ?? currentTarget;
  const canRequest = target.trim() !== "" && !busy;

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

    const trimmedTarget = target.trim();
    const changed = trimmedTarget !== currentTarget;
    const parsed = contactVerifyRequestSchema.safeParse({
      channel,
      ...(changed ? { target: trimmedTarget, currentPassword } : {}),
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

      setErrors(
        Object.keys(next).length > 0
          ? next
          : { form: "Không xác định được thông tin liên hệ cần xác minh." },
      );

      return;
    }

    setErrors({});
    const nextPending: PendingRequest = changed
      ? { target: trimmedTarget, currentPassword }
      : {};

    try {
      const result = await requestVerify.mutateAsync(parsed.data);
      setPendingRequest(nextPending);
      setDevCode(result.devCode);
      setOtpCode(result.devCode ?? "");
      setStep("confirm");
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
          "Không thể gửi yêu cầu xác minh",
          "thông tin liên hệ",
        ),
      });
    }
  };

  const handleResend = async () => {
    try {
      const result = await requestVerify.mutateAsync({ channel, ...(pendingRequest ?? {}) });
      setDevCode(result.devCode);
      setOtpCode(result.devCode ?? "");
      setResendIn(60);
      toast({ title: "Đã gửi lại mã xác thực", variant: "success" });
    } catch (resendError) {
      toast({
        title: "Không gửi lại được mã",
        description: getActionErrorMessage(
          resendError,
          "Không thể gửi lại mã xác minh",
          "thông tin liên hệ",
        ),
        variant: "error",
      });
    }
  };

  const handleConfirm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = contactVerifyConfirmSchema.safeParse({
      channel,
      otpCode: otpCode.trim(),
      ...(pendingRequest?.target !== undefined
        ? { target: pendingRequest.target }
        : {}),
    });

    if (!parsed.success) {
      setErrors({
        otpCode: parsed.error.issues[0]?.message ?? "Mã OTP không hợp lệ.",
      });
      return;
    }

    setErrors({});

    try {
      await confirmVerify.mutateAsync(parsed.data);
      toast({
        title:
          pendingRequest?.target !== undefined
            ? isSms
              ? "Đã cập nhật và xác minh số điện thoại"
              : "Đã cập nhật và xác minh email"
            : isSms
              ? "Đã xác minh số điện thoại"
              : "Đã xác minh email",
        variant: "success",
      });
      onConfirmed();
      onClose();
    } catch (confirmError) {
      setErrors({
        form: getActionErrorMessage(
          confirmError,
          "Không thể xác minh thông tin liên hệ",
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
                {isSms ? "Xác minh số điện thoại" : "Xác minh địa chỉ email"}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                {step === "request"
                  ? "Kiểm tra và chỉnh sửa thông tin liên hệ nếu cần, sau đó nhận mã OTP."
                  : `Nhập mã OTP đã gửi tới ${pendingTarget}.`}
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
                  htmlFor="contact-verify-target"
                  className="flex items-center gap-1.5 text-sm font-medium text-foreground"
                >
                  {isSms ? (
                    <Phone className="size-4" aria-hidden />
                  ) : (
                    <Mail className="size-4" aria-hidden />
                  )}
                  {isSms ? "Số điện thoại cần xác minh" : "Email cần xác minh"}
                </label>
                <input
                  id="contact-verify-target"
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
                    errors.target !== undefined
                      ? "contact-verify-target-error"
                      : undefined
                  }
                  className={cn(
                    fieldBase,
                    errors.target !== undefined ? fieldError : fieldNormal,
                  )}
                />
                {errors.target !== undefined && (
                  <p
                    id="contact-verify-target-error"
                    role="alert"
                    className="text-xs text-destructive"
                  >
                    {errors.target}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Nếu thông tin trên không đúng, hãy chỉnh sửa trước khi gửi
                  mã. Thay đổi thông tin liên hệ cần nhập mật khẩu hiện tại.
                </p>
              </div>

              {targetChanged && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-verify-password"
                    className="text-sm font-medium text-foreground"
                  >
                    Mật khẩu hiện tại
                  </label>
                  <input
                    id="contact-verify-password"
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
                        ? "contact-verify-password-error"
                        : undefined
                    }
                    className={cn(
                      fieldBase,
                      errors.currentPassword !== undefined
                        ? fieldError
                        : fieldNormal,
                    )}
                  />
                  {errors.currentPassword !== undefined && (
                    <p
                      id="contact-verify-password-error"
                      role="alert"
                      className="text-xs text-destructive"
                    >
                      {errors.currentPassword}
                    </p>
                  )}
                </div>
              )}

              {errors.form !== undefined && (
                <p role="alert" className="text-xs text-destructive">
                  {errors.form}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Dialog.Close render={<Button variant="outline" type="button" />}>
                  Hủy
                </Dialog.Close>
                <Button type="submit" disabled={!canRequest}>
                  {requestVerify.isPending ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <ShieldCheck className="size-4" aria-hidden />
                  )}
                  Gửi mã xác minh
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleConfirm} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="contact-verify-otp"
                  className="text-sm font-medium text-foreground"
                >
                  Mã OTP
                </label>
                <input
                  id="contact-verify-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otpCode}
                  onChange={(event) => {
                    setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                    setErrors((current) => ({ ...current, otpCode: undefined }));
                  }}
                  maxLength={6}
                  placeholder="______"
                  aria-invalid={errors.otpCode !== undefined}
                  aria-describedby={
                    errors.otpCode !== undefined
                      ? "contact-verify-otp-error"
                      : undefined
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
                    id="contact-verify-otp-error"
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
                  disabled={resendIn > 0 || requestVerify.isPending}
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
                    disabled={confirmVerify.isPending}
                  >
                    Quay lại
                  </Button>
                  <Button type="submit" disabled={busy}>
                    {confirmVerify.isPending && (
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
