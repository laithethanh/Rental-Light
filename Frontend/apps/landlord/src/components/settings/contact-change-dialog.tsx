import { emailSchema, phoneSchema } from "@repo/contracts";
import type { SendOtpResult } from "@repo/types";
import { Button, Modal, TextField, toast } from "@repo/ui";
import { ArrowLeft, Mail, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { meApi } from "../../lib/account-api";
import { getErrorMessage } from "../../lib/errors";
import { OtpCodeField } from "../account/otp-dialog";

export type ContactChannel = "sms" | "email";

interface OtpChallenge extends SendOtpResult {
  sentAt: number;
}

export interface ContactChangeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  channel: ContactChannel;
  currentValue: string | null;
  verified: boolean;
  onCompleted: () => void | Promise<void>;
}

const CHANNEL_META: Record<
  ContactChannel,
  { label: string; field: string; placeholder: string; icon: typeof Mail }
> = {
  sms: {
    label: "số điện thoại",
    field: "Số điện thoại mới",
    placeholder: "VD: 0901234567",
    icon: Smartphone,
  },
  email: {
    label: "email",
    field: "Email mới",
    placeholder: "VD: ban@example.com",
    icon: Mail,
  },
};

const validateTarget = (
  channel: ContactChannel,
  value: string,
): string | null => {
  const result =
    channel === "email" ? emailSchema.safeParse(value) : phoneSchema.safeParse(value);

  if (result.success) return null;

  return result.error.issues[0]?.message ?? "Thông tin liên hệ không hợp lệ.";
};

export function ContactChangeDialog({
  open,
  onOpenChange,
  channel,
  currentValue,
  verified,
  onCompleted,
}: ContactChangeDialogProps) {
  const meta = CHANNEL_META[channel];
  const contactErrorMessage = (error: unknown, action: string) =>
    getErrorMessage(
      error,
      `${action}. Vui lòng thử lại.`,
      `${action} vì thông tin liên hệ hoặc tài khoản vừa thay đổi ở nơi khác. Vui lòng tải lại trang và thử lại.`,
    );
  const [step, setStep] = useState<"request" | "otp">("request");
  const [target, setTarget] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep("request");
    setTarget(currentValue ?? "");
    setPassword("");
    setCode("");
    setChallenge(null);
    setFieldError(null);
    setOtpError(null);
    setBusy(false);
  }, [open, currentValue]);

  const changed = target.trim() !== (currentValue ?? "");
  const needsPassword = verified || changed;

  const requestOtp = async () => {
    const trimmed = target.trim();

    const targetError = validateTarget(channel, trimmed);
    if (targetError !== null) {
      setFieldError(targetError);
      return;
    }
    if (verified && !changed) {
      setFieldError(`Vui lòng nhập ${meta.label} mới khác ${meta.label} hiện tại.`);
      return;
    }
    if (needsPassword && password.trim() === "") {
      setFieldError("Vui lòng nhập mật khẩu hiện tại để xác nhận.");
      return;
    }

    setBusy(true);
    setFieldError(null);
    setOtpError(null);

    try {
      const result = verified
        ? await meApi.requestContactChange({
            channel,
            target: trimmed,
            currentPassword: password,
          })
        : await meApi.requestContactVerify({
            channel,
            target: changed ? trimmed : undefined,
            currentPassword: changed ? password : undefined,
          });

      setChallenge({ ...result, sentAt: Date.now() });
      setStep("otp");
    } catch (error) {
      const message = contactErrorMessage(
        error,
        verified
          ? `Không thể gửi mã xác thực thay đổi ${meta.label}`
          : `Không thể gửi mã xác thực ${meta.label}`,
      );
      setFieldError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const confirmOtp = async () => {
    if (challenge === null) return;
    const trimmed = target.trim();

    setBusy(true);
    setOtpError(null);

    try {
      if (verified) {
        await meApi.confirmContactChange({ channel, target: trimmed, otpCode: code });
      } else {
        await meApi.confirmContactVerify({
          channel,
          target: changed ? trimmed : undefined,
          otpCode: code,
        });
      }

      toast.success(
        verified
          ? `Đã cập nhật ${meta.label}.`
          : `Đã xác minh ${meta.label}.`,
      );
      await onCompleted();
      onOpenChange(false);
    } catch (error) {
      const message = contactErrorMessage(
        error,
        verified
          ? `Không thể xác nhận thay đổi ${meta.label}`
          : `Không thể xác nhận ${meta.label}`,
      );
      setOtpError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    setOtpError(null);

    try {
      const result = verified
        ? await meApi.requestContactChange({
            channel,
            target: target.trim(),
            currentPassword: password,
          })
        : await meApi.requestContactVerify({
            channel,
            target: changed ? target.trim() : undefined,
            currentPassword: changed ? password : undefined,
          });

      setChallenge({ ...result, sentAt: Date.now() });
      setCode("");
    } catch (error) {
      const message = contactErrorMessage(
        error,
        `Không thể gửi lại mã xác thực ${meta.label}`,
      );
      setOtpError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const Icon = meta.icon;

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
      closeOnBackdrop={!busy}
      size="sm"
      title={
        <span className="flex items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
            <Icon className="size-4" strokeWidth={1.9} aria-hidden />
          </span>
          {verified ? `Thay đổi ${meta.label}` : `Xác minh ${meta.label}`}
        </span>
      }
      description={
        step === "request"
          ? verified
            ? `Mã OTP sẽ được gửi tới ${meta.label} mới để xác nhận thay đổi.`
            : `Xác minh ${meta.label} để nhận thông báo và bảo vệ tài khoản.`
          : undefined
      }
      footer={
        step === "request" ? (
          <div className="flex w-full items-center justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button loading={busy} onClick={() => void requestOtp()}>
              Gửi mã OTP
            </Button>
          </div>
        ) : (
          <div className="flex w-full items-center justify-between gap-2">
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => setStep("request")}
              leftIcon={<ArrowLeft className="size-4" strokeWidth={2} aria-hidden />}
            >
              Quay lại
            </Button>
            <Button
              loading={busy}
              disabled={!/^\d{6}$/.test(code)}
              onClick={() => void confirmOtp()}
            >
              Xác nhận
            </Button>
          </div>
        )
      }
    >
      {step === "request" ? (
        <div className="space-y-4">
          <TextField
            label={meta.field}
            required
            inputMode={channel === "sms" ? "tel" : "email"}
            autoComplete={channel === "sms" ? "tel" : "email"}
            placeholder={meta.placeholder}
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            error={fieldError ?? undefined}
            disabled={busy}
          />

          {needsPassword ? (
            <TextField
              label="Mật khẩu hiện tại"
              required
              type="password"
              autoComplete="current-password"
              placeholder="Nhập mật khẩu để xác nhận"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={busy}
            />
          ) : null}

          <p className="rounded-lg bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            Mã OTP có hiệu lực trong thời gian ngắn. Không chia sẻ mã cho bất kỳ ai.
          </p>
        </div>
      ) : (
        <OtpCodeField
          value={code}
          onChange={setCode}
          error={otpError}
          disabled={busy}
          targetMasked={challenge?.targetMasked ?? null}
          resendAfterSeconds={challenge?.resendAfter ?? 0}
          sentAt={challenge?.sentAt}
          onResend={() => void resend()}
          resending={busy}
          devCode={challenge?.devCode}
        />
      )}
    </Modal>
  );
}
