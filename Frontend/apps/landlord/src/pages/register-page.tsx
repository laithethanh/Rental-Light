import { zodResolver } from "@hookform/resolvers/zod";
import {
  ApiError,
  extractValidationIssues,
  getApiErrorMessage,
  setAccessToken,
} from "@repo/api-client";
import { landlordRegisterSchema } from "@repo/contracts";
import { useSession } from "@repo/ui/vite";
import {
  ArrowLeft,
  Building2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate } from "react-router-dom";
import type { z } from "zod";
import { login, registerLandlord, requestRegistrationOtp } from "../lib/auth-api";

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

const OTP_ERROR_CODES = new Set(["OTP_INVALID", "OTP_EXPIRED", "OTP_TOO_MANY_ATTEMPTS"]);

const inputClass =
  "w-full rounded-lg border border-border bg-card py-2.5 pr-3 pl-9 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";

export function RegisterPage() {
  const session = useSession();
  const navigate = useNavigate();
  const [step, setStep] = useState<"form" | "verify">("form");
  const [pending, setPending] = useState<{
    values: RegisterValues;
    targetMasked: string;
    resendAfter: number;
  } | null>(null);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resending, setResending] = useState(false);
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

  const sendOtp = async (values: RegisterValues, isResend: boolean) => {
    try {
      const result = await requestRegistrationOtp({
        channel: values.otpChannel,
        phone: values.phone,
        email: values.email,
        turnstileToken: "",
      });

      setPending({
        values,
        targetMasked: result.targetMasked,
        resendAfter: result.resendAfter,
      });
      setSecondsLeft(result.resendAfter);

      if (!isResend) {
        setStep("verify");
      }

      return true;
    } catch (otpError) {
      if (otpError instanceof ApiError && otpError.retryAfterSeconds !== undefined) {
        setSecondsLeft(otpError.retryAfterSeconds);
      }

      if (otpError instanceof ApiError && otpError.code === "OTP_RESEND_TOO_SOON" && pending) {
        setSecondsLeft(otpError.retryAfterSeconds ?? pending.resendAfter);
        return false;
      }

      applyServerIssues(otpError);
      return false;
    }
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    setSubmitting(true);

    try {
      await sendOtp(values, false);
    } catch (submitError) {
      applyServerIssues(submitError);
    } finally {
      setSubmitting(false);
    }
  });

  const handleResend = async () => {
    if (pending === null || secondsLeft > 0 || resending) return;

    setError(null);
    setResending(true);

    try {
      await sendOtp(pending.values, true);
    } finally {
      setResending(false);
    }
  };

  const handleVerify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (pending === null || verifyingRef.current) return;

    if (!/^\d{6}$/.test(otp)) {
      setError("Vui lòng nhập đủ 6 chữ số xác thực.");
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

    try {
      const result = await login({ identifier: values.phone, password: values.password });
      setAccessToken(result.tokens.accessToken);
      await session.refetch();
      navigate("/", { replace: true });
    } catch {
      navigate("/login", { replace: true, state: { registered: true } });
    }
  };

  const backToForm = () => {
    setStep("form");
    setOtp("");
    setError(null);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Building2 className="size-6" />
          </span>
          <div>
            <p className="text-lg font-semibold text-foreground">Trọ Tốt</p>
            <p className="text-xs text-muted-foreground">Cổng chủ trọ</p>
          </div>
        </div>

        {step === "form" ? (
          <>
            <h2 className="text-xl font-semibold text-foreground">Đăng ký tài khoản chủ trọ</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Tạo tài khoản riêng cho cổng chủ trọ. Tài khoản người thuê không dùng được ở đây.
            </p>

            <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="fullName" className="text-sm font-medium text-foreground">
                  Họ và tên
                </label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="fullName"
                    autoComplete="name"
                    className={inputClass}
                    placeholder="Nguyễn Văn An"
                    {...form.register("fullName")}
                  />
                </div>
                {form.formState.errors.fullName ? (
                  <p className="text-xs text-status-red-fg">
                    {form.formState.errors.fullName.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="phone" className="text-sm font-medium text-foreground">
                  Số điện thoại
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="phone"
                    autoComplete="tel"
                    className={inputClass}
                    placeholder="09xx xxx xxx"
                    {...form.register("phone")}
                  />
                </div>
                {form.formState.errors.phone ? (
                  <p className="text-xs text-status-red-fg">
                    {form.formState.errors.phone.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="email" className="text-sm font-medium text-foreground">
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    className={inputClass}
                    placeholder="ban@example.com"
                    {...form.register("email")}
                  />
                </div>
                {form.formState.errors.email ? (
                  <p className="text-xs text-status-red-fg">
                    {form.formState.errors.email.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="password" className="text-sm font-medium text-foreground">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    className={inputClass}
                    placeholder="••••••••"
                    {...form.register("password")}
                  />
                </div>
                {form.formState.errors.password ? (
                  <p className="text-xs text-status-red-fg">
                    {form.formState.errors.password.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="confirmPassword" className="text-sm font-medium text-foreground">
                  Nhập lại mật khẩu
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    className={inputClass}
                    placeholder="••••••••"
                    {...form.register("confirmPassword")}
                  />
                </div>
                {form.formState.errors.confirmPassword ? (
                  <p className="text-xs text-status-red-fg">
                    {form.formState.errors.confirmPassword.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="otpChannel" className="text-sm font-medium text-foreground">
                  Nhận mã xác thực qua
                </label>
                <select
                  id="otpChannel"
                  className="w-full rounded-lg border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
                  {...form.register("otpChannel")}
                >
                  <option value="sms">SMS</option>
                  <option value="email">Email</option>
                </select>
              </div>

              {error ? (
                <p className="rounded-lg bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover disabled:opacity-70"
              >
                {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
                {submitting ? "Đang gửi mã…" : "Gửi mã xác thực"}
              </button>
            </form>

            <p className="mt-4 text-center text-sm text-muted-foreground">
              Đã có tài khoản?{" "}
              <Link to="/login" className="font-medium text-primary hover:underline">
                Đăng nhập
              </Link>
            </p>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={backToForm}
              className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> Sửa thông tin
            </button>

            <h2 className="text-xl font-semibold text-foreground">Xác thực tài khoản</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Nhập mã 6 chữ số đã gửi tới {pending?.targetMasked ?? "số điện thoại/email"}.
            </p>

            <form onSubmit={handleVerify} className="mt-6 space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="otp" className="text-sm font-medium text-foreground">
                  Mã xác thực
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otp}
                    onChange={(event) => setOtp(event.target.value.replace(/\D/g, ""))}
                    className={inputClass}
                    placeholder="123456"
                  />
                </div>
              </div>

              {error ? (
                <p className="rounded-lg bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover disabled:opacity-70"
              >
                {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
                {submitting ? "Đang xác thực…" : "Hoàn tất đăng ký"}
              </button>

              <button
                type="button"
                onClick={handleResend}
                disabled={secondsLeft > 0 || resending}
                className="w-full rounded-lg border border-border py-2.5 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-60"
              >
                {resending
                  ? "Đang gửi lại…"
                  : secondsLeft > 0
                    ? `Gửi lại mã sau ${secondsLeft}s`
                    : "Gửi lại mã"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
