"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  detectIdentifierType,
  maskTarget,
  passwordScore,
  resetPasswordSchema,
  type ResetPasswordInput,
} from "@repo/contracts";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { OtpField } from "./otp-field";
import { PasswordField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { FormErrorBanner, useFormError } from "./form-error-banner";
import {
  TurnstileWidget,
  isTurnstileEnabled,
  type TurnstileWidgetHandle,
} from "./turnstile-widget";
import { cn } from "@/lib/utils";
import { DevOtpHint, useCountdown } from "@repo/ui";
import { passwordScoreMeta } from "@/lib/validation";
import { ApiError } from "@repo/api-client";
import {
  extractValidationIssues,
  getApiErrorMessage,
  PASSWORD_RESET_OTP_PURPOSE,
  readOtpDevCode,
  requestPasswordReset,
  resetPassword,
  writeOtpCooldown,
} from "@/lib/auth-api";
import { forgotPasswordHref, loginHref } from "@/lib/auth-redirect";
import { isSmsOtpEnabled } from "@/lib/sms-otp";

interface ResetPasswordFormProps {
  identifier: string;
  expiresIn?: number;
  resendAfter?: number;
  sentAt?: number;
  next?: string;
}

const RESET_FIELDS = ["identifier", "otpCode", "newPassword", "confirmNewPassword"] as const;

type ResetFieldName = (typeof RESET_FIELDS)[number];

const isResetField = (value: string): value is ResetFieldName =>
  (RESET_FIELDS as readonly string[]).includes(value);

const OTP_ERROR_CODES = new Set(["OTP_INVALID", "OTP_EXPIRED", "OTP_TOO_MANY_ATTEMPTS"]);

const resetPasswordResolver = zodResolver(resetPasswordSchema);
const subscribeToStoredDevCode = () => () => {};
const getServerStoredDevCode = (): string | undefined => undefined;

export function ResetPasswordForm({
  identifier,
  expiresIn = 300,
  resendAfter = 60,
  sentAt,
  next,
}: ResetPasswordFormProps) {
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const storedDevCode = useSyncExternalStore(
    subscribeToStoredDevCode,
    () => readOtpDevCode(PASSWORD_RESET_OTP_PURPOSE, identifier),
    getServerStoredDevCode,
  );
  const [devCodeOverride, setDevCodeOverride] = useState<{
    value: string | undefined;
  } | null>(null);
  const devCode = devCodeOverride === null ? storedDevCode : devCodeOverride.value;
  const [otpDraft, setOtpDraft] = useState<string | null>(null);
  const otp = otpDraft ?? devCode ?? "";
  const { formError, formErrorKey, setFormError } = useFormError();
  const { secondsLeft, restart: restartResendCountdown } = useCountdown(resendAfter, {
    startedAt: sentAt,
  });
  const [otpExpiresIn, setOtpExpiresIn] = useState(expiresIn);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resendError, setResendError] = useState<string | undefined>();
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const resendingRef = useRef(false);
  const submittingRef = useRef(false);

  const channel = detectIdentifierType(identifier) === "email" ? "email" : "sms";
  const maskedTarget = maskTarget(channel, identifier);
  const expiresInMinutes = Math.max(1, Math.round(otpExpiresIn / 60));

  useEffect(() => {
    if (sentAt === undefined) return;

    const storedDevCode = readOtpDevCode(PASSWORD_RESET_OTP_PURPOSE, identifier);
    writeOtpCooldown(PASSWORD_RESET_OTP_PURPOSE, identifier, {
      sentAt,
      resendAfter,
      expiresIn,
      ...(storedDevCode !== undefined ? { devCode: storedDevCode } : {}),
    });
  }, [identifier, sentAt, resendAfter, expiresIn]);

  const resolver = useMemo<Resolver<ResetPasswordInput>>(
    () => (values, context, options) =>
      resetPasswordResolver(
        { ...values, otpCode: values.otpCode.length === 6 ? values.otpCode : otp },
        context,
        options,
      ),
    [otp],
  );

  const form = useForm<ResetPasswordInput>({
    resolver,
    defaultValues: {
      identifier,
      otpCode: "",
      newPassword: "",
      confirmNewPassword: "",
    },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  const password = useWatch({ control: form.control, name: "newPassword" }) ?? "";
  const score = passwordScore(password);
  const scoreMeta = passwordScoreMeta[score];

  const handleResend = async () => {
    if (secondsLeft > 0 || resendingRef.current) return;
    if (channel === "sms" && !isSmsOtpEnabled) {
      setResendError("Kênh SMS đã tắt, vui lòng dùng email để nhận mã xác thực.");
      return;
    }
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
        const result = await requestPasswordReset({
          identifier,
          turnstileToken: turnstileToken ?? "",
        });
        const sentAtMs = Date.now();
        writeOtpCooldown(PASSWORD_RESET_OTP_PURPOSE, identifier, {
          sentAt: sentAtMs,
          resendAfter: result.resendAfter,
          expiresIn: result.expiresIn,
          ...(result.devCode !== undefined ? { devCode: result.devCode } : {}),
        });
        setOtpExpiresIn(result.expiresIn);
        restartResendCountdown(result.resendAfter);
        setDevCodeOverride({ value: result.devCode });
        setOtpDraft(null);
        form.setValue("otpCode", result.devCode ?? "", { shouldValidate: false });
        form.clearErrors("otpCode");

        const url = new URL(window.location.href);
        url.searchParams.set("sentAt", String(sentAtMs));
        url.searchParams.set("expiresIn", String(result.expiresIn));
        url.searchParams.set("resendAfter", String(result.resendAfter));
        window.history.replaceState(null, "", url.toString());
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

  const submit = async (values: ResetPasswordInput) => {
    if (submittingRef.current) return;
    submittingRef.current = true;

    try {
      setFormError(undefined);
      setStatus("loading");

      try {
        await resetPassword({
          identifier: values.identifier,
          otpCode: values.otpCode,
          newPassword: values.newPassword,
          confirmNewPassword: values.confirmNewPassword,
        });
        setStatus("success");
      } catch (error) {
        setStatus("idle");

        if (error instanceof ApiError) {
          if (OTP_ERROR_CODES.has(error.code ?? "")) {
            form.setError("otpCode", { message: error.message });
            return;
          }

          let matched = false;
          for (const issue of extractValidationIssues(error)) {
            if (isResetField(issue.path)) {
              form.setError(issue.path, { message: issue.message });
              matched = true;
            }
          }

          if (matched) return;
        }

        setFormError(
          getApiErrorMessage(
            error,
            "Không thể đặt lại mật khẩu. Vui lòng thử lại.",
          ),
        );
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void form.handleSubmit(submit)(event);
  };

  if (identifier.trim().length === 0) {
    return (
      <div className="animate-auth-pop text-center">
        <div className="relative mx-auto grid size-16 place-items-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
          <KeyRound className="relative size-9" strokeWidth={1.8} />
        </div>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight">Thiếu thông tin đặt lại</h1>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
          Vui lòng bắt đầu từ bước quên mật khẩu để nhận mã xác thực trước khi đặt mật khẩu mới.
        </p>
        <Link
          href={forgotPasswordHref(next)}
          className="group mt-7 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:bg-primary-hover hover:shadow-xl hover:shadow-primary/30 active:scale-[0.99]"
        >
          Nhận mã đặt lại
          <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="animate-auth-pop text-center">
        <div className="relative mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <span className="animate-auth-ping absolute inset-0 rounded-full bg-emerald-500/30" />
          <CheckCircle2 className="relative size-9" strokeWidth={1.8} />
        </div>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight">Đặt lại mật khẩu thành công</h1>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
          Mật khẩu của bạn đã được cập nhật. Vì bảo mật, bạn cần đăng nhập lại bằng mật khẩu mới.
        </p>
        <Link
          href={loginHref(next)}
          className="group mt-7 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:bg-primary-hover hover:shadow-xl hover:shadow-primary/30 active:scale-[0.99]"
        >
          Đăng nhập ngay
          <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      </div>
    );
  }

  return (
    <div className="animate-in fade-in slide-in-from-bottom-3 duration-500">
      <header className="mb-6">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[28px]">
          Đặt lại mật khẩu
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Nhập mã xác thực và mật khẩu mới để hoàn tất khôi phục tài khoản.
        </p>
      </header>

      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormErrorBanner message={formError} focusKey={formErrorKey} />

        <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-4">
          <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <KeyRound className="size-4.5" strokeWidth={1.9} />
          </span>
          <div className="text-sm">
            <p className="font-semibold text-foreground">Mã xác thực đã được gửi</p>
            <p className="mt-0.5 leading-relaxed text-muted-foreground">
              Gửi tới <span className="font-semibold text-foreground">{maskedTarget}</span> qua{" "}
              <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                {channel === "sms" ? (
                  <MessageSquare className="size-3.5" strokeWidth={2} />
                ) : (
                  <Mail className="size-3.5" strokeWidth={2} />
                )}
                {channel === "sms" ? "SMS" : "email"}
              </span>
              . Mã có hiệu lực trong {expiresInMinutes} phút.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-foreground">
              Mã xác thực
              <span aria-hidden className="ml-0.5 text-destructive">*</span>
            </label>
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={secondsLeft > 0 || sendingOtp}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary transition-colors hover:text-primary-hover disabled:cursor-not-allowed disabled:text-muted-foreground"
            >
              <RefreshCw className={cn("size-3.5", sendingOtp && "animate-spin")} />
              {secondsLeft > 0 ? `Gửi lại sau ${secondsLeft}s` : "Gửi lại mã"}
            </button>
          </div>
          {resendError !== undefined && (
            <p role="alert" className="text-right text-xs font-medium text-destructive">
              {resendError}
            </p>
          )}
          <OtpField
            value={otp}
            onChange={(value) => {
              setOtpDraft(value);
              form.setValue("otpCode", value, { shouldValidate: value.length === 6 });
            }}
            error={Boolean(errors.otpCode)}
            disabled={status === "loading"}
          />
          {devCode ? <DevOtpHint code={devCode} /> : null}
          {errors.otpCode && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {errors.otpCode.message}
            </p>
          )}
        </div>

        <TurnstileWidget
          ref={turnstileRef}
          onToken={setTurnstileToken}
          onError={() => setFormError("Không tải được captcha, vui lòng tải lại trang.")}
        />

        <PasswordField
          id="newPassword"
          label="Mật khẩu mới"
          icon={Lock}
          placeholder="Tối thiểu 8 ký tự"
          autoComplete="new-password"
          error={errors.newPassword?.message}
          hint={
            password.length > 0 ? (
              <div className="space-y-1.5 pt-0.5">
                <div className="flex gap-1">
                  {[0, 1, 2, 3].map((segment) => (
                    <span
                      key={segment}
                      className={cn(
                        "h-1 flex-1 rounded-full transition-colors duration-300",
                        segment < score ? scoreMeta.color : "bg-muted",
                      )}
                    />
                  ))}
                </div>
                <p>
                  Độ mạnh:{" "}
                  <span className="font-semibold text-foreground">{scoreMeta.label}</span>
                </p>
              </div>
            ) : undefined
          }
          {...form.register("newPassword")}
        />

        <PasswordField
          id="confirmNewPassword"
          label="Xác nhận mật khẩu mới"
          icon={Lock}
          placeholder="Nhập lại mật khẩu mới"
          autoComplete="new-password"
          error={errors.confirmNewPassword?.message}
          {...form.register("confirmNewPassword")}
        />

        <SubmitButton type="submit" loading={status === "loading"}>
          {status === "loading" ? (
            "Đang đặt lại…"
          ) : (
            <>
              Đặt lại mật khẩu
              <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </>
          )}
        </SubmitButton>
      </form>

      <div className="mt-6 flex items-center justify-between text-sm">
        <Link
          href={forgotPasswordHref(next)}
          className="inline-flex items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Đổi số điện thoại / email
        </Link>
        <Link
          href={loginHref(next)}
          className="font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
        >
          Về đăng nhập
        </Link>
      </div>

      <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.9} />
        Mật khẩu mới giúp bảo vệ tài khoản của bạn.
      </div>
    </div>
  );
}
