import { zodResolver } from "@hookform/resolvers/zod";
import {
  ApiError,
  extractValidationIssues,
  getApiErrorMessage,
} from "@repo/api-client";
import { landlordRegisterSchema } from "@repo/contracts";
import { TurnstileWidget, type TurnstileWidgetHandle } from "@repo/ui";
import { useSession } from "@repo/ui/vite";
import {
  ArrowRight,
  Lock,
  Mail,
  Phone,
  Smartphone,
  UserRound,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import type { z } from "zod";
import { AuthShell } from "../components/auth/auth-shell";
import {
  FormErrorBanner,
  StepIndicator,
  SubmitButton,
} from "../components/auth/feedback";
import { PasswordField, TextField } from "../components/auth/field";
import { PasswordStrength } from "../components/auth/password-strength";
import { useRegisterFlow } from "../components/auth/register-flow-context";
import { cn } from "../lib/cn";
import { loginHref, registerVerifyHref, safeInternalPath, safeNextPath } from "../lib/auth-redirect";
import { requestRegistrationOtp } from "../lib/auth-api";
import { isSmsOtpEnabled } from "../lib/sms-otp";
import {
  isTurnstileEnabled,
  TURNSTILE_LOAD_ERROR_MESSAGE,
  TURNSTILE_REQUIRED_MESSAGE,
  TURNSTILE_SITE_KEY,
} from "../lib/turnstile";

type RegisterValues = z.infer<typeof landlordRegisterSchema>;

const DEFAULT_OTP_CHANNEL = isSmsOtpEnabled ? "sms" : "email";
const OTP_CHANNEL_OPTIONS = [
  ...(isSmsOtpEnabled
    ? ([{ value: "sms", label: "Tin nhắn SMS", icon: Smartphone }] as const)
    : []),
  { value: "email", label: "Email", icon: Mail },
] as const;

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

export function RegisterPage() {
  const session = useSession();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { pending, setPending } = useRegisterFlow();

  const nextPath = safeInternalPath(searchParams.get("next")) ?? pending?.next;

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const submittingRef = useRef(false);

  const initialOtpChannel =
    pending?.otpChannel === "sms" && !isSmsOtpEnabled
      ? "email"
      : (pending?.otpChannel ?? DEFAULT_OTP_CHANNEL);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(landlordRegisterSchema),
    defaultValues: {
      fullName: pending?.fullName ?? "",
      phone: pending?.phone ?? "",
      email: pending?.email ?? "",
      password: pending?.password ?? "",
      confirmPassword: pending?.password ?? "",
      otpChannel: initialOtpChannel,
    },
    mode: "onTouched",
  });

  const { errors } = form.formState;
  const password = form.watch("password");
  const otpChannel = form.watch("otpChannel");

  if (session.status === "authenticated") {
    return <Navigate to={safeNextPath(nextPath)} replace />;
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
      setError(
        getApiErrorMessage(
          submitError,
          "Không thể gửi mã xác thực đăng ký. Vui lòng kiểm tra kết nối và thử lại.",
        ),
      );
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

  const handleContinue = async (values: RegisterValues) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setError(null);

    try {
      // OTP gắn với số điện thoại/email, không gắn với họ tên hay mật khẩu.
      const otpTargetMatches =
        pending !== null &&
        pending.phone === values.phone &&
        pending.email === values.email &&
        pending.otpChannel === values.otpChannel;

      const elapsedMs =
        pending !== null ? Date.now() - pending.sentAt : Number.POSITIVE_INFINITY;

      // Chỉ tái sử dụng OTP khi còn hiệu lực VÀ vẫn đang trong thời gian chờ gửi lại.
      const canReusePendingOtp =
        otpTargetMatches &&
        pending !== null &&
        elapsedMs < pending.expiresIn * 1000 &&
        elapsedMs < pending.resendAfter * 1000;

      if (canReusePendingOtp && pending !== null) {
        setPending({
          ...pending,
          fullName: values.fullName,
          password: values.password,
          next: nextPath,
        });
        navigate(registerVerifyHref(nextPath));
        return;
      }

      const token = ensureTurnstile();
      if (token === null) return;

      setSubmitting(true);

      try {
        const result = await requestRegistrationOtp({
          channel: values.otpChannel,
          phone: values.phone,
          email: values.email,
          turnstileToken: token,
        });

        setPending({
          fullName: values.fullName,
          phone: values.phone,
          email: values.email,
          password: values.password,
          otpChannel: values.otpChannel,
          targetMasked: result.targetMasked,
          expiresIn: result.expiresIn,
          resendAfter: result.resendAfter,
          sentAt: Date.now(),
          devCode: result.devCode,
          next: nextPath,
        });

        navigate(registerVerifyHref(nextPath));
      } catch (otpError) {
        // Server vẫn còn cooldown (lệch đồng hồ): OTP cũ vẫn dùng được, vào trang
        // xác thực để hiển thị nốt thời gian chờ thay vì báo lỗi khó hiểu.
        if (
          otpError instanceof ApiError &&
          otpError.code === "OTP_RESEND_TOO_SOON" &&
          otpTargetMatches &&
          pending !== null
        ) {
          setPending({
            ...pending,
            fullName: values.fullName,
            password: values.password,
            next: nextPath,
          });
          navigate(registerVerifyHref(nextPath));
          return;
        }

        applyServerIssues(otpError);
      } finally {
        resetTurnstile();
      }
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void form.handleSubmit(handleContinue)(event);
  };

  return (
    <AuthShell>
      <div className="animate-auth-rise mx-auto w-full max-w-[560px]">
        <div className="relative rounded-2xl border border-border/70 bg-card/85 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_28px_64px_-32px_rgba(15,23,42,0.32)] backdrop-blur-xl sm:p-8">
          <div className="mb-6">
            <StepIndicator steps={["Thông tin", "Xác thực"]} current={0} />
          </div>

          <header className="mb-5">
            <h1 className="text-[26px] leading-tight font-extrabold tracking-tight text-foreground">
              Tạo tài khoản chủ trọ
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Điền thông tin bên dưới và xác thực số điện thoại/email để bắt đầu
              quản lý phòng, hợp đồng và hoá đơn trên một bảng điều khiển duy nhất.
            </p>
          </header>

          <form onSubmit={onSubmit} className="space-y-4" noValidate>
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
                className="grid auto-cols-fr grid-flow-col gap-2 rounded-xl border border-border/70 bg-muted/40 p-1"
              >
                {OTP_CHANNEL_OPTIONS.map((option) => {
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
              to={loginHref(nextPath)}
              className="font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
            >
              Đăng nhập
            </Link>
          </p>
        </div>
      </div>
    </AuthShell>
  );
}
