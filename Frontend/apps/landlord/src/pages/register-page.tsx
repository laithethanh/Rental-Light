import { zodResolver } from "@hookform/resolvers/zod";
import {
  ApiError,
  extractValidationIssues,
  getApiErrorMessage,
  setAccessToken,
} from "@repo/api-client";
import { landlordRegisterSchema } from "@repo/contracts";
import { TurnstileWidget, type TurnstileWidgetHandle } from "@repo/ui";
import { useSession } from "@repo/ui/vite";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Smartphone,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate } from "react-router-dom";
import type { z } from "zod";
import { AuthShell } from "../components/auth/auth-shell";
import {
  FormErrorBanner,
  StepIndicator,
  SubmitButton,
} from "../components/auth/feedback";
import { PasswordField, TextField } from "../components/auth/field";
import { OtpInput } from "../components/auth/otp-input";
import { PasswordStrength } from "../components/auth/password-strength";
import { cn } from "../lib/cn";
import { login, registerLandlord, requestRegistrationOtp } from "../lib/auth-api";
import {
  isTurnstileEnabled,
  TURNSTILE_LOAD_ERROR_MESSAGE,
  TURNSTILE_REQUIRED_MESSAGE,
  TURNSTILE_SITE_KEY,
} from "../lib/turnstile";

type RegisterValues = z.infer<typeof landlordRegisterSchema>;

const FIELD_NAMES = [
  "fullName",
  "phone",
  "email",
  "password",
  "confirmPassword",
  "otpChannel",
] as const;

const isRegisterField = (value: string): value is (typeof FIELD_NAMES)[number] =>
  (FIELD_NAMES as readonly string[]).includes(value);

const OTP_ERROR_CODES = new Set([
  "OTP_INVALID",
  "OTP_EXPIRED",
  "OTP_TOO_MANY_ATTEMPTS",
]);

interface PendingRegistration {
  values: RegisterValues;
  targetMasked: string;
  resendAfter: number;
  expiresIn: number;
  channel: RegisterValues["otpChannel"];
}

const waitLabel = (seconds: number): string =>
  seconds >= 60 ? `${Math.ceil(seconds / 60)} phút` : `${seconds} giây`;

export function RegisterPage() {
  const session = useSession();
  const navigate = useNavigate();

  const [step, setStep] = useState<"form" | "verify">("form");
  const [pending, setPending] = useState<PendingRegistration | null>(null);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resending, setResending] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const verifyingRef = useRef(false);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(landlordRegisterSchema),
    defaultValues: {
      fullName: "",
      phone: "",
      email: "",
      password: "",
      confirmPassword: "",
      otpChannel: "sms",
    },
    mode: "onTouched",
  });

  const { errors } = form.formState;
  const password = form.watch("password");
  const otpChannel = form.watch("otpChannel");

  useEffect(() => {
    if (secondsLeft <= 0) return;

    const timer = window.setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  if (session.status === "authenticated") {
    return <Navigate to="/" replace />;
  }

  const applyServerIssues = (submitError: unknown) => {
    let matched = false;

    if (submitError instanceof ApiError) {
      if (submitError.code === "PHONE_ALREADY_REGISTERED") {
        form.setError("phone", { message: submitError.message });
        matched = true;
      } else if (submitError.code === "EMAIL_ALREADY_REGISTERED") {
        form.setError("email", { message: submitError.message });
        matched = true;
      } else {
        for (const issue of extractValidationIssues(submitError)) {
          if (isRegisterField(issue.path)) {
            form.setError(issue.path, { message: issue.message });
            matched = true;
          }
        }
      }
    }

    if (!matched) {
      setError(getApiErrorMessage(submitError));
    }
  };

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

  const sendOtp = async (values: RegisterValues, token: string) => {
    try {
      const result = await requestRegistrationOtp({
        channel: values.otpChannel,
        phone: values.phone,
        email: values.email,
        turnstileToken: token,
      });

      setPending({
        values,
        targetMasked: result.targetMasked,
        resendAfter: result.resendAfter,
        expiresIn: result.expiresIn,
        channel: result.channel,
      });
      setSecondsLeft(result.resendAfter);

      return true;
    } catch (otpError) {
      if (otpError instanceof ApiError && otpError.retryAfterSeconds !== undefined) {
        setSecondsLeft(otpError.retryAfterSeconds);
      }

      if (
        otpError instanceof ApiError &&
        otpError.code === "OTP_RESEND_TOO_SOON" &&
        pending !== null
      ) {
        setSecondsLeft(otpError.retryAfterSeconds ?? pending.resendAfter);
        return false;
      }

      applyServerIssues(otpError);
      return false;
    }
  };

  const onRequestOtp = form.handleSubmit(async (values) => {
    setError(null);

    const token = ensureTurnstile();
    if (token === null) return;

    setSubmitting(true);

    try {
      const sent = await sendOtp(values, token);
      if (sent) {
        setStep("verify");
      }
    } finally {
      setSubmitting(false);
      resetTurnstile();
    }
  });

  const handleResend = async () => {
    if (pending === null || secondsLeft > 0 || resending) return;

    const token = ensureTurnstile();
    if (token === null) return;

    setError(null);
    setResending(true);

    try {
      await sendOtp(pending.values, token);
    } finally {
      setResending(false);
      resetTurnstile();
    }
  };

  const handleVerify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (pending === null || verifyingRef.current) return;

    if (!/^\d{6}$/.test(otp)) {
      setError("Vui lòng nhập đủ 6 chữ số của mã xác thực.");
      return;
    }

    verifyingRef.current = true;
    setError(null);
    setSubmitting(true);

    const { values } = pending;

    try {
      await registerLandlord({
        fullName: values.fullName,
        phone: values.phone,
        email: values.email,
        password: values.password,
        confirmPassword: values.password,
        otpCode: otp,
        otpChannel: values.otpChannel,
      });
    } catch (registerError) {
      if (
        registerError instanceof ApiError &&
        registerError.code !== undefined &&
        OTP_ERROR_CODES.has(registerError.code)
      ) {
        setError(registerError.message);
      } else {
        setError(getApiErrorMessage(registerError));
      }
      return;
    } finally {
      setSubmitting(false);
      verifyingRef.current = false;
    }

    const token = turnstileToken ?? "";

    if (isTurnstileEnabled && token === "") {
      navigate("/login", { replace: true, state: { registered: true } });
      return;
    }

    try {
      const result = await login({
        identifier: values.phone,
        password: values.password,
        turnstileToken: token,
      });
      setAccessToken(result.tokens.accessToken);
      await session.refetch();
      navigate("/", { replace: true });
    } catch {
      resetTurnstile();
      navigate("/login", { replace: true, state: { registered: true } });
    }
  };

  const backToForm = () => {
    setStep("form");
    setOtp("");
    setError(null);
  };

  const channelLabel = pending?.channel === "email" ? "email" : "tin nhắn SMS";

  return (
    <AuthShell>
      <div className="animate-auth-rise mx-auto w-full max-w-[560px]">
        <div className="relative rounded-2xl border border-border/70 bg-card/85 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_28px_64px_-32px_rgba(15,23,42,0.32)] backdrop-blur-xl sm:p-8">
          <div className="mb-6">
            <StepIndicator
              steps={["Thông tin", "Xác thực"]}
              current={step === "form" ? 0 : 1}
            />
          </div>

          {step === "form" ? (
            <>
              <header className="mb-5">
                <h1 className="text-[26px] leading-tight font-extrabold tracking-tight text-foreground">
                  Tạo tài khoản chủ trọ
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Tài khoản chủ trọ chỉ dùng cho cổng quản lý nhà trọ. Tài khoản
                  người thuê không đăng nhập được tại đây.
                </p>
              </header>

              <form onSubmit={onRequestOtp} className="space-y-4" noValidate>
                <FormErrorBanner message={error} />

                <TextField
                  id="fullName"
                  label="Họ và tên"
                  icon={UserRound}
                  placeholder="Nguyễn Văn An"
                  autoComplete="name"
                  error={errors.fullName?.message}
                  {...form.register("fullName")}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    id="phone"
                    label="Số điện thoại"
                    icon={Phone}
                    placeholder="0912 345 678"
                    autoComplete="tel"
                    inputMode="tel"
                    error={errors.phone?.message}
                    {...form.register("phone")}
                  />

                  <TextField
                    id="email"
                    label="Email"
                    icon={Mail}
                    placeholder="ban@email.com"
                    autoComplete="email"
                    inputMode="email"
                    type="email"
                    error={errors.email?.message}
                    {...form.register("email")}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <PasswordField
                    id="password"
                    label="Mật khẩu"
                    icon={Lock}
                    placeholder="Tối thiểu 8 ký tự"
                    autoComplete="new-password"
                    error={errors.password?.message}
                    {...form.register("password")}
                  />

                  <PasswordField
                    id="confirmPassword"
                    label="Nhập lại mật khẩu"
                    icon={Lock}
                    placeholder="Nhập lại mật khẩu"
                    autoComplete="new-password"
                    error={errors.confirmPassword?.message}
                    {...form.register("confirmPassword")}
                  />
                </div>

                <PasswordStrength value={password} />

                <div className="space-y-1.5">
                  <span className="text-sm font-semibold text-foreground">
                    Nhận mã xác thực qua
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Kênh nhận mã xác thực"
                    className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 bg-muted/40 p-1"
                  >
                    {(
                      [
                        { value: "sms", label: "Tin nhắn SMS", icon: Smartphone },
                        { value: "email", label: "Email", icon: Mail },
                      ] as const
                    ).map((option) => {
                      const selected = otpChannel === option.value;

                      return (
                        <label
                          key={option.value}
                          className={cn(
                            "flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-all duration-200 select-none",
                            selected
                              ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <input
                            type="radio"
                            value={option.value}
                            className="sr-only"
                            {...form.register("otpChannel")}
                          />
                          <option.icon
                            className={cn(
                              "size-4",
                              selected ? "text-primary" : "text-muted-foreground/70",
                            )}
                            strokeWidth={1.9}
                            aria-hidden
                          />
                          {option.label}
                        </label>
                      );
                    })}
                  </div>
                  {errors.otpChannel ? (
                    <p className="text-xs font-medium text-destructive">
                      {errors.otpChannel.message}
                    </p>
                  ) : null}
                </div>

                <TurnstileWidget
                  ref={turnstileRef}
                  siteKey={TURNSTILE_SITE_KEY}
                  onToken={setTurnstileToken}
                  onError={() => setError(TURNSTILE_LOAD_ERROR_MESSAGE)}
                />

                <div className="pt-1">
                  <SubmitButton loading={submitting}>
                    {submitting ? (
                      "Đang gửi mã…"
                    ) : (
                      <>
                        Tiếp tục
                        <ArrowRight
                          className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden
                        />
                      </>
                    )}
                  </SubmitButton>
                </div>
              </form>

              <p className="mt-5 text-center text-sm text-muted-foreground">
                Đã có tài khoản?{" "}
                <Link
                  to="/login"
                  className="font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
                >
                  Đăng nhập
                </Link>
              </p>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={backToForm}
                className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="size-4" aria-hidden />
                Sửa thông tin
              </button>

              <header className="mb-5">
                <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <KeyRound className="size-6" strokeWidth={1.8} aria-hidden />
                </div>
                <h1 className="text-[26px] leading-tight font-extrabold tracking-tight text-foreground">
                  Xác thực tài khoản
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Nhập mã gồm 6 chữ số vừa gửi tới{" "}
                  <span className="font-semibold text-foreground">
                    {pending?.targetMasked ?? "số điện thoại/email của bạn"}
                  </span>{" "}
                  qua {channelLabel}.
                </p>
              </header>

              <form onSubmit={handleVerify} className="space-y-4" noValidate>
                <FormErrorBanner message={error} />

                <OtpInput
                  value={otp}
                  onChange={(next) => {
                    setOtp(next);
                    if (error) setError(null);
                  }}
                  disabled={submitting}
                  invalid={error !== null}
                  autoFocus
                />

                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="size-3.5" aria-hidden />
                    {pending ? `Mã có hiệu lực ${waitLabel(pending.expiresIn)}` : "Mã có hiệu lực trong vài phút"}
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

                {isTurnstileEnabled ? (
                  <p className="text-center text-xs text-muted-foreground">
                    Hoàn tất captcha để được tự động đăng nhập sau khi xác thực.
                  </p>
                ) : null}

                <div className="pt-1">
                  <SubmitButton loading={submitting}>
                    {submitting ? (
                      "Đang xác thực…"
                    ) : (
                      <>
                        Hoàn tất đăng ký
                        <ArrowRight className="size-4" aria-hidden />
                      </>
                    )}
                  </SubmitButton>
                </div>
              </form>

              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/40 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                <p>
                  Sau khi xác thực, tài khoản của bạn sẵn sàng để tạo nhà trọ đầu
                  tiên và gửi duyệt tin đăng.
                </p>
              </div>

              {submitting ? (
                <p className="mt-3 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  Đang tạo tài khoản…
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </AuthShell>
  );
}
