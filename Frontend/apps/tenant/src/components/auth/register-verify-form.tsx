"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { OtpField } from "./otp-field";
import { SubmitButton } from "./submit-button";
import { RegisterSteps } from "./register-steps";
import { FormErrorBanner, useFormError } from "./form-error-banner";
import {
  TurnstileWidget,
  isTurnstileEnabled,
  type TurnstileWidgetHandle,
} from "./turnstile-widget";
import { useCountdown, DevOtpHint } from "@repo/ui";
import { cn } from "@/lib/utils";
import { ApiError, setAccessToken } from "@repo/api-client";
import {
  formatRetryAfter,
  getApiErrorMessage,
  login,
  registerTenant,
  requestRegistrationOtp,
} from "@/lib/auth-api";
import { registerHref, safeNextPath } from "@/lib/auth-redirect";
import { useSession } from "@/hooks/use-session";
import { useToast } from "@/components/providers/toast-provider";
import { useRegisterFlow } from "./register-flow-context";

const OTP_ERROR_CODES = new Set(["OTP_INVALID", "OTP_EXPIRED", "OTP_TOO_MANY_ATTEMPTS"]);

interface RegisterVerifyFormProps {
  next?: string;
}

export function RegisterVerifyForm({ next }: RegisterVerifyFormProps) {
  const router = useRouter();
  const session = useSession();
  const { toast } = useToast();
  const { pending, hydrated, setPending, clearPending } = useRegisterFlow();
  const effectiveNext = pending?.next ?? next;
  const [otpDraft, setOtpDraft] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | undefined>();
  const [resendError, setResendError] = useState<string | undefined>();
  const { formError, formErrorKey, setFormError } = useFormError();
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [completed, setCompleted] = useState(false);
  const [registeredName, setRegisteredName] = useState("");
  const { secondsLeft, restart: restartResendCountdown } = useCountdown(
    pending?.resendAfter ?? 0,
    { startedAt: pending?.sentAt },
  );
  const [sendingOtp, setSendingOtp] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const resendingRef = useRef(false);
  const verifyingRef = useRef(false);
  const otp = otpDraft ?? pending?.devCode ?? "";

  useEffect(() => {
    if (!hydrated) return;

    if (!completed && pending === null) {
      router.replace(registerHref(next));
    }
  }, [completed, hydrated, pending, next, router]);

  const handleResend = async () => {
    if (pending === null || secondsLeft > 0 || resendingRef.current) return;
    resendingRef.current = true;

    try {
      setFormError(undefined);
      setResendError(undefined);

      if (isTurnstileEnabled && (turnstileToken === null || turnstileToken === "")) {
        setResendError("Vui lòng hoàn tất xác thực captcha để gửi lại mã.");
        return;
      }

      setSendingOtp(true);

      try {
        const result = await requestRegistrationOtp({
          channel: pending.otpChannel,
          phone: pending.phone,
          email: pending.email,
          turnstileToken: turnstileToken ?? "",
        });

        setPending({
          ...pending,
          targetMasked: result.targetMasked,
          expiresIn: result.expiresIn,
          resendAfter: result.resendAfter,
          sentAt: Date.now(),
          devCode: result.devCode,
        });
        restartResendCountdown(result.resendAfter);
        setOtpDraft(null);
        setOtpError(undefined);
      } catch (error) {
        if (error instanceof ApiError && error.retryAfterSeconds !== undefined) {
          restartResendCountdown(error.retryAfterSeconds);
        }
        setResendError(
          getApiErrorMessage(
            error,
            "Không thể gửi lại mã xác thực. Vui lòng thử lại.",
          ),
        );
      } finally {
        setSendingOtp(false);
        turnstileRef.current?.reset();
      }
    } finally {
      resendingRef.current = false;
    }
  };

  const handleVerify = async () => {
    if (pending === null || verifyingRef.current) return;
    verifyingRef.current = true;

    try {
      if (otp.length !== 6) {
        setOtpError("Vui lòng nhập đủ 6 chữ số xác thực.");
        return;
      }

      setOtpError(undefined);
      setFormError(undefined);
      setStatus("loading");

      const current = pending;

      try {
        await registerTenant({
          fullName: current.fullName,
          phone: current.phone,
          email: current.email,
          password: current.password,
          confirmPassword: current.password,
          otpCode: otp,
          otpChannel: current.otpChannel,
        });

        setRegisteredName(current.fullName);
        setStatus("success");
        setCompleted(true);

        const target = safeNextPath(current.next ?? next);

        // Backend không trả token khi đăng ký, nên tự đăng nhập bằng thông tin
        // vừa tạo để vào thẳng portal. Nếu thất bại (vd bắt captcha), quay về
        // trang đăng nhập kèm thông báo thành công.
        try {
          const result = await login({
            identifier: current.phone,
            password: current.password,
            turnstileToken: turnstileToken ?? "",
          });

          setAccessToken(result.tokens.accessToken);
          await session.refetch();
          clearPending();
          toast({
            title: "Chào mừng bạn đến Rental Light",
            description: "Tài khoản của bạn đã sẵn sàng.",
            variant: "success",
          });
          router.replace(target);
        } catch {
          clearPending();
          const params = new URLSearchParams({ registered: "1", next: target });

          router.replace(`/login?${params.toString()}`);
        }
      } catch (error) {
        setStatus("idle");

        if (error instanceof ApiError && OTP_ERROR_CODES.has(error.code ?? "")) {
          if (error.code === "OTP_TOO_MANY_ATTEMPTS" || error.code === "OTP_EXPIRED") {
            setPending({ ...current, sentAt: 0 });
            restartResendCountdown(0);
          }
          setOtpError(error.message);
          return;
        }

        setFormError(
          getApiErrorMessage(
            error,
            "Không thể xác thực tài khoản. Vui lòng thử lại.",
          ),
        );
      }
    } finally {
      verifyingRef.current = false;
    }
  };

  if (status === "success") {
    return (
      <div className="animate-auth-pop text-center">
        <div className="relative mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <span className="animate-auth-ping absolute inset-0 rounded-full bg-emerald-500/30" />
          <CheckCircle2 className="relative size-9" strokeWidth={1.8} />
        </div>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight">Tạo tài khoản thành công</h1>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
          Chào mừng {registeredName}! Tài khoản người thuê của bạn đã sẵn sàng.
        </p>
        <div className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Đang đưa bạn vào trang quản lý…
        </div>
      </div>
    );
  }

  if (pending === null) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground" role="status">
        {hydrated ? "Đang chuyển về trang đăng ký…" : "Đang tải thông tin đăng ký…"}
      </div>
    );
  }

  const expiresInMinutes = Math.max(1, Math.round(pending.expiresIn / 60));

  return (
    <div>
      <RegisterSteps step={2} />

      <div className="animate-in fade-in slide-in-from-right-3 duration-500">
        <header className="mb-6">
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[28px]">
            Xác thực tài khoản
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Nhập mã 6 chữ số để hoàn tất đăng ký.
          </p>
        </header>

        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void handleVerify();
          }}
          className="space-y-5"
        >
          <FormErrorBanner message={formError} focusKey={formErrorKey} />

          <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-4">
            <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <KeyRound className="size-[18px]" strokeWidth={1.9} />
            </span>
            <div className="text-sm">
              <p className="font-semibold text-foreground">Mã xác thực đã được gửi</p>
              <p className="mt-0.5 leading-relaxed text-muted-foreground">
                Gửi tới{" "}
                <span className="font-semibold text-foreground">{pending.targetMasked}</span> qua{" "}
                {pending.otpChannel === "sms" ? "SMS" : "email"}. Mã có hiệu lực trong{" "}
                {expiresInMinutes} phút.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <OtpField
              value={otp}
              onChange={(value) => {
                setOtpDraft(value);
                if (otpError) setOtpError(undefined);
              }}
              error={Boolean(otpError)}
              disabled={status === "loading"}
            />
            {pending.devCode ? <DevOtpHint code={pending.devCode} /> : null}
            {otpError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {otpError}
              </p>
            )}
          </div>

          <TurnstileWidget
            ref={turnstileRef}
            onToken={setTurnstileToken}
            onError={() => setFormError("Không tải được captcha, vui lòng tải lại trang.")}
          />

          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              onClick={() => router.push(registerHref(effectiveNext))}
              className="inline-flex items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-4" />
              Quay lại
            </button>
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={secondsLeft > 0 || sendingOtp}
              className="inline-flex items-center gap-1.5 font-semibold text-primary transition-colors hover:text-primary-hover disabled:cursor-not-allowed disabled:text-muted-foreground"
            >
              <RefreshCw className={cn("size-3.5", sendingOtp && "animate-spin")} />
              {secondsLeft > 0 ? `Gửi lại sau ${formatRetryAfter(secondsLeft)}` : "Gửi lại mã"}
            </button>
          </div>

          {resendError !== undefined && (
            <p role="alert" className="text-right text-xs font-medium text-destructive">
              {resendError}
            </p>
          )}

          <SubmitButton type="submit" loading={status === "loading"}>
            {status === "loading" ? "Đang tạo tài khoản…" : "Hoàn tất đăng ký"}
          </SubmitButton>
        </form>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.9} />
          Mã xác thực giúp bảo vệ tài khoản của bạn.
        </div>
      </div>
    </div>
  );
}
