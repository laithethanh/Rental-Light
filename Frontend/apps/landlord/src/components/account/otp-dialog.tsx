import { Button, DevOtpHint, Modal, useCountdown } from "@repo/ui";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { OtpInput } from "../auth/otp-input";

export interface OtpCodeFieldProps {
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  hint?: ReactNode;
  disabled?: boolean;
  autoFocus?: boolean;
  targetMasked?: string | null;
  resendAfterSeconds: number;
  sentAt?: number;
  onResend?: () => void;
  resending?: boolean;
  /** Mã OTP backend trả về ở dev khi gửi SMS qua provider console. */
  devCode?: string | null;
}

export function OtpCodeField({
  value,
  onChange,
  error,
  hint,
  disabled = false,
  autoFocus = true,
  targetMasked,
  resendAfterSeconds,
  sentAt,
  onResend,
  resending = false,
  devCode,
}: OtpCodeFieldProps) {
  const { secondsLeft, isActive } = useCountdown(resendAfterSeconds, {
    startedAt: sentAt,
    seedFromStartedAt: sentAt !== undefined,
  });
  const autoFilledDevCode = useRef<string | null>(null);

  useEffect(() => {
    if (devCode === undefined || devCode === null || devCode === "") {
      autoFilledDevCode.current = null;
      return;
    }

    if (autoFilledDevCode.current === devCode) return;

    autoFilledDevCode.current = devCode;
    onChange(devCode);
  }, [devCode, onChange]);

  return (
    <div className="space-y-2.5">
      <div className="flex justify-center">
        <OtpInput
          value={value}
          onChange={onChange}
          disabled={disabled}
          invalid={error !== undefined && error !== null}
          autoFocus={autoFocus}
        />
      </div>

      {devCode !== undefined && devCode !== null && devCode !== "" ? (
        <DevOtpHint code={devCode} />
      ) : null}

      {error !== undefined && error !== null ? (
        <p role="alert" className="text-center text-xs font-medium text-destructive">
          {error}
        </p>
      ) : hint !== undefined ? (
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          {hint}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="size-3.5 shrink-0" strokeWidth={1.9} aria-hidden />
          {targetMasked !== undefined && targetMasked !== null && targetMasked !== ""
            ? `Mã gửi tới ${targetMasked}`
            : "Nhập mã xác thực 6 chữ số"}
        </span>
        {isActive ? (
          <span className="tabular-nums">Gửi lại sau {secondsLeft}s</span>
        ) : onResend !== undefined ? (
          <button
            type="button"
            disabled={resending}
            onClick={onResend}
            className="inline-flex items-center gap-1 rounded-sm font-medium text-primary outline-none transition-colors hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            <RefreshCw
              className={resending ? "size-3 animate-spin" : "size-3"}
              strokeWidth={2}
              aria-hidden
            />
            Gửi lại mã
          </button>
        ) : null}
      </div>
    </div>
  );
}

export interface OtpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (code: string) => void;
  title?: ReactNode;
  description?: ReactNode;
  submitLabel?: string;
  pending?: boolean;
  error?: string | null;
  targetMasked?: string | null;
  resendAfterSeconds?: number;
  sentAt?: number;
  onResend?: () => void;
  resending?: boolean;
  /** Mã OTP backend trả về ở dev khi gửi SMS qua provider console. */
  devCode?: string | null;
  children?: ReactNode;
}

export function OtpDialog({
  open,
  onOpenChange,
  onSubmit,
  title = "Xác thực bằng mã OTP",
  description,
  submitLabel = "Xác nhận",
  pending = false,
  error,
  targetMasked,
  resendAfterSeconds = 0,
  sentAt,
  onResend,
  resending = false,
  devCode,
  children,
}: OtpDialogProps) {
  const [code, setCode] = useState("");

  useEffect(() => {
    if (!open) setCode("");
  }, [open]);

  const complete = /^\d{6}$/.test(code);

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
      closeOnBackdrop={!pending}
      size="sm"
      title={title}
      description={description}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            form="otp-dialog-form"
            loading={pending}
            disabled={!complete}
          >
            {submitLabel}
          </Button>
        </div>
      }
    >
      <form
        id="otp-dialog-form"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (complete && !pending) onSubmit(code);
        }}
      >
        {children}
        <OtpCodeField
          value={code}
          onChange={setCode}
          error={error}
          disabled={pending}
          targetMasked={targetMasked}
          resendAfterSeconds={resendAfterSeconds}
          sentAt={sentAt}
          onResend={onResend}
          resending={resending}
          devCode={devCode}
        />
      </form>
    </Modal>
  );
}
