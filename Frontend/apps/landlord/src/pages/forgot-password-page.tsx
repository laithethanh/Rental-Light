import { zodResolver } from "@hookform/resolvers/zod";
import {
  ApiError,
  extractValidationIssues,
  getApiErrorMessage,
} from "@repo/api-client";
import { forgotPasswordSchema, passwordSchema, type ForgotPasswordInput } from "@repo/contracts";
import { TurnstileWidget, type TurnstileWidgetHandle } from "@repo/ui";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { AuthShell } from "../components/auth/auth-shell";
import {
  FormErrorBanner,
  StepIndicator,
  SubmitButton,
} from "../components/auth/feedback";
import { PasswordField, TextField } from "../components/auth/field";
import { OtpInput } from "../components/auth/otp-input";
import { PasswordStrength } from "../components/auth/password-strength";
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

const OTP_ERROR_CODES = new Set([
  "OTP_INVALID",
  "OTP_EXPIRED",
  "OTP_TOO_MANY_ATTEMPTS",
]);

const waitLabel = (seconds: number): string =>
  seconds >= 60 ? `${Math.ceil(seconds / 60)} phút` : `${seconds} giây`;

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

export function ForgotPasswordPage() {
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [identifier, setIdentifier] = useState("");
  const [expiresIn, setExpiresIn] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const submittingRef = useRef(false);

  const requestForm = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { identifier: "" },
    mode: "onTouched",
  });

  const resetForm = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { otpCode: "", newPassword: "", confirmNewPassword: "" },
    mode: "onTouched",
  });

  const newPassword = resetForm.watch("newPassword");

  useEffect(() => {
    if (secondsLeft <= 0) return;

    const timer = window.setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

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

  const sendResetOtp = async (value: string, token: string): Promise<boolean> => {
    try {
      const result = await requestPasswordReset({
        identifier: value,
        turnstileToken: token,
      });

      setExpiresIn(result.expiresIn);
      setSecondsLeft(result.resendAfter);
      return true;
    } catch (otpError) {
      if (otpError instanceof ApiError && otpError.retryAfterSeconds !== undefined) {
        setSecondsLeft(otpError.retryAfterSeconds);
      }

      setError(getApiErrorMessage(otpError));
      return false;
    }
  };

  const onRequest = requestForm.handleSubmit(async (values) => {
    setError(null);

    const token = ensureTurnstile();
    if (token === null) return;

    setSending(true);

    try {
      const sent = await sendResetOtp(values.identifier.trim(), token);

      if (sent) {
        setIdentifier(values.identifier.trim());
        setStep("reset");
        resetForm.reset();
      }
    } finally {
      setSending(false);
      resetTurnstile();
    }
  });

  const handleResend = async () => {
    if (secondsLeft > 0 || resending || identifier === "") return;

    const token = ensureTurnstile();
    if (token === null) return;

    setError(null);
    setResending(true);

    try {
      await sendResetOtp(identifier, token);
    } finally {
      setResending(false);
      resetTurnstile();
    }
  };

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submittingRef.current) return;

    const valid = await resetForm.trigger();
    if (!valid) return;

    submittingRef.current = true;
    setError(null);
    setSubmitting(true);

    try {
      const values = resetForm.getValues();

      await resetPassword({
        identifier,
        otpCode: values.otpCode.trim(),
        newPassword: values.newPassword,
        confirmNewPassword: values.confirmNewPassword,
      });

      resetForm.reset();
      setStep("done");
    } catch (resetError) {
      if (
        resetError instanceof ApiError &&
        resetError.code !== undefined &&
        OTP_ERROR_CODES.has(resetError.code)
      ) {
        resetForm.setError("otpCode", { message: resetError.message });
      } else if (
        resetError instanceof ApiError &&
        (resetError.code === "PASSWORD_UNCHANGED" || resetError.code === "PASSWORD_TOO_WEAK")
      ) {
        resetForm.setError("newPassword", { message: resetError.message });
      } else {
        for (const issue of extractValidationIssues(resetError)) {
          if (
            issue.path === "otpCode" ||
            issue.path === "newPassword" ||
            issue.path === "confirmNewPassword"
          ) {
            resetForm.setError(issue.path, { message: issue.message });
          }
        }

        setError(getApiErrorMessage(resetError));
      }
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  };

  const backToRequest = () => {
    setStep("request");
    setError(null);
    resetForm.reset();
  };

  return (
    <AuthShell>
      <div className="animate-auth-rise mx-auto w-full max-w-[480px]">
        <div className="relative rounded-2xl border border-border/70 bg-card/85 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_28px_64px_-32px_rgba(15,23,42,0.32)] backdrop-blur-xl sm:p-8">
          {step === "done" ? (
            <div className="animate-auth-pop py-6 text-center">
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
                  to="/login"
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-colors hover:bg-primary-hover"
                >
                  Về trang đăng nhập
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <StepIndicator
                  steps={["Xác minh", "Mật khẩu mới"]}
                  current={step === "request" ? 0 : 1}
                />
              </div>

              {step === "request" ? (
                <>
                  <header className="mb-5">
                    <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                      <KeyRound className="size-6" strokeWidth={1.8} aria-hidden />
                    </div>
                    <h1 className="text-[26px] leading-tight font-extrabold tracking-tight text-foreground">
                      Quên mật khẩu
                    </h1>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      Nhập số điện thoại hoặc email đã đăng ký. Chúng tôi sẽ gửi
                      mã xác thực để đặt lại mật khẩu.
                    </p>
                  </header>

                  <form onSubmit={onRequest} className="space-y-4" noValidate>
                    <FormErrorBanner message={error} />

                    <TextField
                      id="identifier"
                      label="Số điện thoại hoặc email"
                      icon={UserRound}
                      placeholder="0912 345 678 hoặc ban@email.com"
                      autoComplete="username"
                      error={requestForm.formState.errors.identifier?.message}
                      {...requestForm.register("identifier")}
                    />

                    <TurnstileWidget
                      ref={turnstileRef}
                      siteKey={TURNSTILE_SITE_KEY}
                      onToken={setTurnstileToken}
                      onError={() => setError(TURNSTILE_LOAD_ERROR_MESSAGE)}
                    />

                    <div className="pt-1">
                      <SubmitButton loading={sending}>
                        {sending ? (
                          "Đang gửi mã…"
                        ) : (
                          <>
                            Gửi mã xác thực
                            <ArrowRight className="size-4" aria-hidden />
                          </>
                        )}
                      </SubmitButton>
                    </div>
                  </form>

                  <p className="mt-5 text-center text-sm text-muted-foreground">
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-1.5 font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
                    >
                      <ArrowLeft className="size-4" aria-hidden />
                      Quay lại đăng nhập
                    </Link>
                  </p>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={backToRequest}
                    className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <ArrowLeft className="size-4" aria-hidden />
                    Đổi số điện thoại/email
                  </button>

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
                        value={resetForm.watch("otpCode")}
                        onChange={(next) => {
                          resetForm.setValue("otpCode", next, {
                            shouldValidate: true,
                          });
                          if (error) setError(null);
                        }}
                        disabled={submitting}
                        invalid={Boolean(resetForm.formState.errors.otpCode)}
                        autoFocus
                      />
                      {resetForm.formState.errors.otpCode ? (
                        <p role="alert" className="text-center text-xs font-medium text-destructive">
                          {resetForm.formState.errors.otpCode.message}
                        </p>
                      ) : null}
                      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <ShieldCheck className="size-3.5" aria-hidden />
                          {expiresIn > 0
                            ? `Mã có hiệu lực ${waitLabel(expiresIn)}`
                            : "Mã có hiệu lực trong vài phút"}
                        </span>
                        {secondsLeft > 0 ? (
                          <span>Gửi lại sau {secondsLeft}s</span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleResend}
                            disabled={resending}
                            className="font-semibold text-primary transition-colors hover:text-primary-hover hover:underline disabled:opacity-60"
                          >
                            {resending ? "Đang gửi…" : "Gửi lại mã"}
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
                      error={resetForm.formState.errors.newPassword?.message}
                      {...resetForm.register("newPassword")}
                    />

                    <PasswordStrength value={newPassword} />

                    <PasswordField
                      id="confirmNewPassword"
                      label="Nhập lại mật khẩu mới"
                      icon={Lock}
                      placeholder="Nhập lại mật khẩu mới"
                      autoComplete="new-password"
                      error={resetForm.formState.errors.confirmNewPassword?.message}
                      {...resetForm.register("confirmNewPassword")}
                    />

                    <div className="pt-1">
                      <SubmitButton loading={submitting}>
                        {submitting ? (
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
                </>
              )}
            </>
          )}
        </div>
      </div>
    </AuthShell>
  );
}
