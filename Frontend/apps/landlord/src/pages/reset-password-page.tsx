import { zodResolver } from "@hookform/resolvers/zod";
import {
  ApiError,
  extractValidationIssues,
  formatRetryAfter,
  getApiErrorMessage,
  PASSWORD_RESET_OTP_PURPOSE,
  readOtpDevCode,
  resolveOtpSentAt,
  writeOtpCooldown,
} from "@repo/api-client";
import { passwordSchema } from "@repo/contracts";
import {
  DevOtpHint,
  TurnstileWidget,
  useCountdown,
  type TurnstileWidgetHandle,
} from "@repo/ui";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { Link, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { AuthShell } from "../components/auth/auth-shell";
import {
  FormErrorBanner,
  StepIndicator,
  SubmitButton,
} from "../components/auth/feedback";
import { PasswordField } from "../components/auth/field";
import { OtpInput } from "../components/auth/otp-input";
import { PasswordStrength } from "../components/auth/password-strength";
import { cn } from "../lib/cn";
import { forgotPasswordHref, loginHref, safeInternalPath } from "../lib/auth-redirect";
import { requestPasswordReset, resetPassword } from "../lib/auth-api";
import {
  isTurnstileEnabled,
  TURNSTILE_LOAD_ERROR_MESSAGE,
  TURNSTILE_REQUIRED_MESSAGE,
  TURNSTILE_SITE_KEY,
} from "../lib/turnstile";

const resetPasswordFormSchema = z
  .object({
    otpCode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Vui lòng nhập đủ 6 chữ số của mã xác thực."),
    newPassword: passwordSchema,
    confirmNewPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu mới."),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    path: ["confirmNewPassword"],
    message: "Mật khẩu xác nhận không khớp.",
  });

type ResetPasswordValues = z.infer<typeof resetPasswordFormSchema>;

const RESET_FIELDS = ["otpCode", "newPassword", "confirmNewPassword"] as const;

type ResetFieldName = (typeof RESET_FIELDS)[number];

const isResetField = (value: string): value is ResetFieldName =>
  (RESET_FIELDS as readonly string[]).includes(value);

const OTP_ERROR_CODES = new Set([
  "OTP_INVALID",
  "OTP_EXPIRED",
  "OTP_TOO_MANY_ATTEMPTS",
]);

const waitLabel = (seconds: number): string =>
  seconds >= 60 ? `${Math.ceil(seconds / 60)} phút` : `${seconds} giây`;

const readParam = (value: string | null): string => (value ?? "").trim();

const readPositiveInt = (value: string | null, fallback: number): number => {
  const parsed = Number.parseInt(value ?? "", 10);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const readTimestamp = (value: string | null): number | undefined => {
  const parsed = Number.parseInt(value ?? "", 10);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

const maskIdentifier = (value: string): string => {
  const trimmed = value.trim();
  const atIndex = trimmed.indexOf("@");

  if (atIndex > 0) {
    const name = trimmed.slice(0, atIndex);
    const domain = trimmed.slice(atIndex + 1);
    const visible = name.slice(0, Math.min(2, name.length));
    return `${visible}***@${domain}`;
  }

  const digits = trimmed.replace(/\s+/g, "");

  if (digits.length <= 4) {
    return digits;
  }

  return `${"*".repeat(Math.max(0, digits.length - 3))}${digits.slice(-3)}`;
};

export function ResetPasswordPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const identifier = readParam(searchParams.get("identifier"));
  const nextPath = safeInternalPath(searchParams.get("next"));
  const initialExpiresIn = readPositiveInt(searchParams.get("expiresIn"), 300);
  const resendAfter = readPositiveInt(searchParams.get("resendAfter"), 60);
  const sentAt = readTimestamp(searchParams.get("sentAt"));

  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [devCode, setDevCode] = useState<string | undefined>(() =>
    readOtpDevCode(PASSWORD_RESET_OTP_PURPOSE, identifier),
  );
  const [otp, setOtp] = useState(() => devCode ?? "");
  const [otpExpiresIn, setOtpExpiresIn] = useState(initialExpiresIn);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const resendingRef = useRef(false);
  const submittingRef = useRef(false);

  const { secondsLeft, restart: restartResendCountdown } = useCountdown(resendAfter, {
    startedAt: sentAt,
    seedFromStartedAt: true,
  });

  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { otpCode: devCode ?? "", newPassword: "", confirmNewPassword: "" },
    mode: "onTouched",
  });

  const newPassword = form.watch("newPassword");

  useEffect(() => {
    if (sentAt === undefined) return;

    writeOtpCooldown(PASSWORD_RESET_OTP_PURPOSE, identifier, {
      sentAt,
      resendAfter,
      expiresIn: otpExpiresIn,
      ...(devCode !== undefined ? { devCode } : {}),
    });
  }, [identifier, sentAt, resendAfter, otpExpiresIn, devCode]);

  const resetTurnstile = () => {
    setTurnstileToken(null);
    turnstileRef.current?.reset();
  };

  const ensureTurnstile = (): string | null => {
    if (!isTurnstileEnabled) return "";

    if (turnstileToken === null || turnstileToken === "") {
      setError(TURNSTILE_REQUIRED_MESSAGE);
      return null;
    }

    return turnstileToken;
  };

  const handleResend = async () => {
    if (identifier === "" || secondsLeft > 0 || resendingRef.current) return;
    resendingRef.current = true;

    try {
      setError(null);

      const token = ensureTurnstile();
      if (token === null) return;

      setSendingOtp(true);

      try {
        const result = await requestPasswordReset({
          identifier,
          turnstileToken: token,
        });
        const nextSentAt = resolveOtpSentAt(PASSWORD_RESET_OTP_PURPOSE, identifier, result);

        setOtpExpiresIn(result.expiresIn);
        restartResendCountdown(result.resendAfter);
        setDevCode(result.devCode);
        setOtp(result.devCode ?? "");
        form.setValue("otpCode", result.devCode ?? "", { shouldValidate: false });
        form.clearErrors("otpCode");

        const params = new URLSearchParams(searchParams);
        params.set("identifier", identifier);
        params.set("expiresIn", String(result.expiresIn));
        params.set("resendAfter", String(result.resendAfter));
        params.set("sentAt", String(nextSentAt));
        if (nextPath !== undefined) {
          params.set("next", nextPath);
        }
        setSearchParams(params, { replace: true });
      } catch (otpError) {
        if (otpError instanceof ApiError && otpError.retryAfterSeconds !== undefined) {
          restartResendCountdown(otpError.retryAfterSeconds);
        }
        setError(
          getApiErrorMessage(
            otpError,
            "Không thể gửi lại mã xác thực đặt lại mật khẩu. Vui lòng thử lại.",
          ),
        );
      } finally {
        setSendingOtp(false);
        resetTurnstile();
      }
    } finally {
      resendingRef.current = false;
    }
  };

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submittingRef.current) return;

    const valid = await form.trigger();
    if (!valid) return;

    submittingRef.current = true;
    setError(null);
    setStatus("loading");

    try {
      const values = form.getValues();

      await resetPassword({
        identifier,
        otpCode: values.otpCode.trim(),
        newPassword: values.newPassword,
        confirmNewPassword: values.confirmNewPassword,
      });

      form.reset();
      setStatus("success");
    } catch (resetError) {
      setStatus("idle");

      if (resetError instanceof ApiError) {
        if (OTP_ERROR_CODES.has(resetError.code ?? "")) {
          form.setError("otpCode", { message: resetError.message });
          return;
        }

        if (
          resetError.code === "PASSWORD_UNCHANGED" ||
          resetError.code === "PASSWORD_TOO_WEAK"
        ) {
          form.setError("newPassword", { message: resetError.message });
          return;
        }

        let matched = false;
        for (const issue of extractValidationIssues(resetError)) {
          if (isResetField(issue.path)) {
            form.setError(issue.path, { message: issue.message });
            matched = true;
          }
        }

        if (matched) return;
      }

      setError(
        getApiErrorMessage(
          resetError,
          "Không thể đặt lại mật khẩu. Vui lòng kiểm tra kết nối và thử lại.",
        ),
      );
    } finally {
      submittingRef.current = false;
    }
  };

  if (identifier === "") {
    return (
      <AuthShell>
        <div className="animate-auth-rise mx-auto w-full max-w-[480px]">
          <div className="rounded-2xl border border-border/70 bg-card/85 p-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_28px_64px_-32px_rgba(15,23,42,0.32)] backdrop-blur-xl sm:p-8">
            <div className="mx-auto grid size-16 place-items-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <KeyRound className="size-9" strokeWidth={1.8} aria-hidden />
            </div>
            <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-foreground">
              Thiếu thông tin đặt lại
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
              Vui lòng bắt đầu từ bước quên mật khẩu để nhận mã xác thực trước
              khi đặt mật khẩu mới.
            </p>
            <div className="pt-6">
              <Link
                to={forgotPasswordHref(nextPath)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-colors hover:bg-primary-hover"
              >
                Nhận mã đặt lại
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </AuthShell>
    );
  }

  if (status === "success") {
    return (
      <AuthShell>
        <div className="animate-auth-rise mx-auto w-full max-w-[480px]">
          <div className="animate-auth-pop rounded-2xl border border-border/70 bg-card/85 p-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_28px_64px_-32px_rgba(15,23,42,0.32)] backdrop-blur-xl sm:p-8">
            <div className="relative mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <span className="animate-auth-ping absolute inset-0 rounded-full bg-emerald-500/25" />
              <CheckCircle2 className="relative size-9" strokeWidth={1.8} aria-hidden />
            </div>
            <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-foreground">
              Đặt lại mật khẩu thành công
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
              Vì an toàn, tất cả phiên đăng nhập cũ đã được đăng xuất. Hãy đăng
              nhập lại bằng mật khẩu mới.
            </p>
            <div className="pt-6">
              <Link
                to={loginHref(nextPath)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-colors hover:bg-primary-hover"
              >
                Về trang đăng nhập
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="animate-auth-rise mx-auto w-full max-w-[480px]">
        <div className="relative rounded-2xl border border-border/70 bg-card/85 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_28px_64px_-32px_rgba(15,23,42,0.32)] backdrop-blur-xl sm:p-8">
          <div className="mb-6">
            <StepIndicator steps={["Xác minh", "Mật khẩu mới"]} current={1} />
          </div>

          <Link
            to={forgotPasswordHref(nextPath)}
            className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Đổi số điện thoại/email
          </Link>

          <header className="mb-5">
            <h1 className="text-[26px] leading-tight font-extrabold tracking-tight text-foreground">
              Đặt mật khẩu mới
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Nhập mã 6 chữ số vừa gửi tới{" "}
              <span className="font-semibold text-foreground">
                {maskIdentifier(identifier)}
              </span>{" "}
              và mật khẩu mới của bạn.
            </p>
          </header>

          <form onSubmit={handleReset} className="space-y-4" noValidate>
            <FormErrorBanner message={error} />

            <div className="space-y-2">
              <OtpInput
                value={otp}
                onChange={(next) => {
                  setOtp(next);
                  form.setValue("otpCode", next, { shouldValidate: true });
                  if (error) setError(null);
                }}
                disabled={status === "loading"}
                invalid={Boolean(form.formState.errors.otpCode)}
                autoFocus
              />
              {devCode ? <DevOtpHint code={devCode} /> : null}
              {form.formState.errors.otpCode ? (
                <p role="alert" className="text-center text-xs font-medium text-destructive">
                  {form.formState.errors.otpCode.message}
                </p>
              ) : null}
              <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5" aria-hidden />
                  {otpExpiresIn > 0
                    ? `Mã có hiệu lực ${waitLabel(otpExpiresIn)}`
                    : "Mã có hiệu lực trong vài phút"}
                </span>
                {secondsLeft > 0 ? (
                  <span>Gửi lại sau {formatRetryAfter(secondsLeft)}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleResend()}
                    disabled={sendingOtp}
                    className="inline-flex items-center gap-1.5 font-semibold text-primary transition-colors hover:text-primary-hover hover:underline disabled:opacity-60"
                  >
                    <RefreshCw className={cn("size-3.5", sendingOtp && "animate-spin")} aria-hidden />
                    {sendingOtp ? "Đang gửi…" : "Gửi lại mã"}
                  </button>
                )}
              </div>
              <TurnstileWidget
                ref={turnstileRef}
                siteKey={TURNSTILE_SITE_KEY}
                onToken={setTurnstileToken}
                onError={() => setError(TURNSTILE_LOAD_ERROR_MESSAGE)}
              />
            </div>

            <PasswordField
              id="newPassword"
              label="Mật khẩu mới"
              icon={Lock}
              placeholder="Tối thiểu 8 ký tự"
              autoComplete="new-password"
              error={form.formState.errors.newPassword?.message}
              {...form.register("newPassword")}
            />

            <PasswordStrength value={newPassword} />

            <PasswordField
              id="confirmNewPassword"
              label="Nhập lại mật khẩu mới"
              icon={Lock}
              placeholder="Nhập lại mật khẩu mới"
              autoComplete="new-password"
              error={form.formState.errors.confirmNewPassword?.message}
              {...form.register("confirmNewPassword")}
            />

            <div className="pt-1">
              <SubmitButton loading={status === "loading"}>
                {status === "loading" ? (
                  "Đang xử lý…"
                ) : (
                  <>
                    Đặt lại mật khẩu
                    <ArrowRight className="size-4" aria-hidden />
                  </>
                )}
              </SubmitButton>
            </div>
          </form>
        </div>
      </div>
    </AuthShell>
  );
}
