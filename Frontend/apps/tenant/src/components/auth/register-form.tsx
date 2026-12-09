"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { OtpField } from "./otp-field";
import { PasswordField, TextField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { cn } from "@/lib/utils";
import { tenantRegisterSchema } from "@repo/contracts";
import { ApiError } from "@repo/api-client";
import { maskTarget, passwordScore, passwordScoreMeta, type OtpChannel } from "@/lib/validation";
import {
  extractValidationIssues,
  getApiErrorMessage,
  registerTenant,
  requestRegistrationOtp,
} from "@/lib/auth-api";

const registerFormSchema = tenantRegisterSchema.and(
  z.object({
    acceptTerms: z
      .boolean()
      .refine((value) => value, "Bạn cần đồng ý với điều khoản để tiếp tục."),
  }),
);

type RegisterValues = z.infer<typeof registerFormSchema>;

const REGISTER_FIELDS = [
  "fullName",
  "phone",
  "email",
  "password",
  "confirmPassword",
  "acceptTerms",
] as const;

type RegisterFieldName = (typeof REGISTER_FIELDS)[number];

const isRegisterField = (value: string): value is RegisterFieldName =>
  (REGISTER_FIELDS as readonly string[]).includes(value);

const OTP_ERROR_CODES = new Set(["OTP_INVALID", "OTP_EXPIRED", "OTP_TOO_MANY_ATTEMPTS"]);

function FormErrorBanner({ message }: { message?: string }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
      <span>{message}</span>
    </div>
  );
}

function StepBadge({
  index,
  active,
  done,
  label,
}: {
  index: number;
  active: boolean;
  done: boolean;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={cn(
          "grid size-7 place-items-center rounded-full text-xs font-bold transition-all duration-300",
          done || active
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-muted-foreground",
          active && !done && "ring-4 ring-primary/15",
        )}
      >
        {done ? <Check className="size-3.5" strokeWidth={3} /> : index}
      </span>
      <span
        className={cn(
          "text-xs font-semibold transition-colors",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
    </div>
  );
}

export function RegisterForm() {
  const [step, setStep] = useState<1 | 2>(1);
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | undefined>();
  const [targetMasked, setTargetMasked] = useState("");
  const [expiresIn, setExpiresIn] = useState(300);
  const [seconds, setSeconds] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      fullName: "",
      phone: "",
      email: "",
      password: "",
      confirmPassword: "",
      otpChannel: "sms",
      acceptTerms: false,
    },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  const password = useWatch({ control: form.control, name: "password" }) ?? "";
  const channel = useWatch({ control: form.control, name: "otpChannel" }) ?? "sms";
  const score = passwordScore(password);
  const scoreMeta = passwordScoreMeta[score];

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const applyServerIssues = (error: unknown, targetField: "phone" | "email") => {
    let matched = false;

    if (error instanceof ApiError) {
      if (error.code === "PHONE_ALREADY_REGISTERED") {
        form.setError("phone", { message: error.message });
        matched = true;
      } else if (error.code === "EMAIL_ALREADY_REGISTERED") {
        form.setError("email", { message: error.message });
        matched = true;
      } else {
        for (const issue of extractValidationIssues(error)) {
          const field = issue.path === "target" ? targetField : issue.path;

          if (isRegisterField(field)) {
            form.setError(field, { message: issue.message });
            matched = true;
          }
        }
      }
    }

    if (!matched) {
      setFormError(getApiErrorMessage(error));
    }
  };

  const sendOtp = async (values: RegisterValues) => {
    const channel = values.otpChannel;
    const target = channel === "sms" ? values.phone : values.email;

    const result = await requestRegistrationOtp({ channel, target });

    setTargetMasked(result.targetMasked);
    setExpiresIn(result.expiresIn);
    setSeconds(result.resendAfter);
    setOtp("");
    setOtpError(undefined);
  };

  const handleContinue = async () => {
    setFormError(undefined);

    const valid = await form.trigger([...REGISTER_FIELDS]);
    if (!valid) return;

    const values = form.getValues();
    const targetField = values.otpChannel === "sms" ? "phone" : "email";

    setSendingOtp(true);
    try {
      await sendOtp(values);
      setStep(2);
    } catch (error) {
      applyServerIssues(error, targetField);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleResend = async () => {
    if (seconds > 0 || sendingOtp) return;

    setFormError(undefined);
    const values = form.getValues();

    setSendingOtp(true);
    try {
      await sendOtp(values);
    } catch (error) {
      if (error instanceof ApiError && error.retryAfterSeconds !== undefined) {
        setSeconds(error.retryAfterSeconds);
      }
      setFormError(getApiErrorMessage(error));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerify = async () => {
    if (otp.length !== 6) {
      setOtpError("Vui lòng nhập đủ 6 chữ số xác thực.");
      return;
    }

    setOtpError(undefined);
    setFormError(undefined);
    setStatus("loading");

    const values = form.getValues();
    const targetField = values.otpChannel === "sms" ? "phone" : "email";

    try {
      await registerTenant({
        fullName: values.fullName,
        phone: values.phone,
        email: values.email,
        password: values.password,
        confirmPassword: values.confirmPassword,
        otpCode: otp,
        otpChannel: values.otpChannel,
      });
      setStatus("success");
    } catch (error) {
      setStatus("idle");

      if (error instanceof ApiError && OTP_ERROR_CODES.has(error.code ?? "")) {
        setOtpError(error.message);
        return;
      }

      if (
        error instanceof ApiError &&
        (error.code === "PHONE_ALREADY_REGISTERED" || error.code === "EMAIL_ALREADY_REGISTERED")
      ) {
        setStep(1);
      }

      applyServerIssues(error, targetField);
    }
  };

  if (status === "success") {
    const fullName = form.getValues("fullName");
    return (
      <div className="animate-auth-pop text-center">
        <div className="relative mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <span className="animate-auth-ping absolute inset-0 rounded-full bg-emerald-500/30" />
          <CheckCircle2 className="relative size-9" strokeWidth={1.8} />
        </div>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight">Tạo tài khoản thành công</h1>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
          Chào mừng {fullName}! Tài khoản người thuê của bạn đã sẵn sàng. Đăng nhập để bắt đầu tìm
          phòng.
        </p>
        <Link
          href="/login"
          className="group mt-7 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:bg-primary-hover hover:shadow-xl hover:shadow-primary/30 active:scale-[0.99]"
        >
          Đăng nhập ngay
          <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      </div>
    );
  }

  const fallbackTarget = channel === "sms" ? form.getValues("phone") : form.getValues("email");
  const maskedTarget = targetMasked || maskTarget(channel as OtpChannel, fallbackTarget);
  const expiresInMinutes = Math.max(1, Math.round(expiresIn / 60));

  return (
    <div>
      <div className="mb-7 flex items-center gap-3">
        <StepBadge index={1} active={step >= 1} done={step > 1} label="Thông tin" />
        <span
          className={cn(
            "h-px flex-1 transition-colors duration-300",
            step > 1 ? "bg-primary/50" : "bg-border",
          )}
        />
        <StepBadge index={2} active={step >= 2} done={false} label="Xác thực" />
      </div>

      {step === 1 ? (
        <div key="step-1" className="animate-in fade-in slide-in-from-right-3 duration-500">
          <header className="mb-6">
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[28px]">
              Tạo tài khoản người thuê
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Chỉ mất một phút để bắt đầu tìm tổ ấm của bạn.
            </p>
          </header>

          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void handleContinue();
            }}
            className="space-y-4"
          >
            <FormErrorBanner message={formError} />

            <TextField
              id="fullName"
              label="Họ và tên"
              icon={UserRound}
              placeholder="Nguyễn Văn A"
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
                inputMode="tel"
                autoComplete="tel"
                error={errors.phone?.message}
                {...form.register("phone")}
              />
              <TextField
                id="email"
                label="Email"
                icon={Mail}
                placeholder="ban@email.com"
                type="email"
                autoComplete="email"
                error={errors.email?.message}
                {...form.register("email")}
              />
            </div>

            <PasswordField
              id="password"
              label="Mật khẩu"
              icon={Lock}
              placeholder="Tối thiểu 8 ký tự"
              autoComplete="new-password"
              error={errors.password?.message}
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
              {...form.register("password")}
            />

            <PasswordField
              id="confirmPassword"
              label="Xác nhận mật khẩu"
              icon={Lock}
              placeholder="Nhập lại mật khẩu"
              autoComplete="new-password"
              error={errors.confirmPassword?.message}
              {...form.register("confirmPassword")}
            />

            <div className="space-y-2">
              <p className="text-sm font-semibold text-foreground">Nhận mã xác thực qua</p>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted p-1">
                {(
                  [
                    { value: "sms", label: "SMS", icon: MessageSquare },
                    { value: "email", label: "Email", icon: Mail },
                  ] as const
                ).map((option) => {
                  const selected = channel === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        form.setValue("otpChannel", option.value, { shouldValidate: true })
                      }
                      className={cn(
                        "inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-200",
                        selected
                          ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                      aria-pressed={selected}
                    >
                      <option.icon className="size-4" strokeWidth={1.9} />
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="acceptTerms"
                className="flex cursor-pointer items-start gap-2.5 text-sm text-muted-foreground"
              >
                <input
                  id="acceptTerms"
                  type="checkbox"
                  className="mt-0.5 size-4 shrink-0 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  {...form.register("acceptTerms")}
                />
                <span>
                  Tôi đồng ý với{" "}
                  <Link href="#" className="font-semibold text-primary hover:underline">
                    Điều khoản
                  </Link>{" "}
                  và{" "}
                  <Link href="#" className="font-semibold text-primary hover:underline">
                    Chính sách bảo mật
                  </Link>
                  .
                </span>
              </label>
              {errors.acceptTerms && (
                <p className="text-xs font-medium text-destructive">{errors.acceptTerms.message}</p>
              )}
            </div>

            <div className="pt-1">
              <SubmitButton type="submit" loading={sendingOtp}>
                {sendingOtp ? (
                  "Đang gửi mã…"
                ) : (
                  <>
                    Tiếp tục
                    <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </>
                )}
              </SubmitButton>
            </div>
          </form>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            Đã có tài khoản?{" "}
            <Link
              href="/login"
              className="font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
            >
              Đăng nhập
            </Link>
          </p>
        </div>
      ) : (
        <div key="step-2" className="animate-in fade-in slide-in-from-right-3 duration-500">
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
            <FormErrorBanner message={formError} />

            <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-4">
              <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <KeyRound className="size-[18px]" strokeWidth={1.9} />
              </span>
              <div className="text-sm">
                <p className="font-semibold text-foreground">Mã xác thực đã được gửi</p>
                <p className="mt-0.5 leading-relaxed text-muted-foreground">
                  Gửi tới{" "}
                  <span className="font-semibold text-foreground">{maskedTarget}</span> qua{" "}
                  {channel === "sms" ? "SMS" : "email"}. Mã có hiệu lực trong{" "}
                  {expiresInMinutes} phút.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <OtpField
                value={otp}
                onChange={(value) => {
                  setOtp(value);
                  if (otpError) setOtpError(undefined);
                }}
                error={Boolean(otpError)}
                disabled={status === "loading"}
              />
              {otpError && <p className="text-xs font-medium text-destructive">{otpError}</p>}
            </div>

            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                Quay lại
              </button>
              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={seconds > 0 || sendingOtp}
                className="inline-flex items-center gap-1.5 font-semibold text-primary transition-colors hover:text-primary-hover disabled:cursor-not-allowed disabled:text-muted-foreground"
              >
                <RefreshCw className={cn("size-3.5", sendingOtp && "animate-spin")} />
                {seconds > 0 ? `Gửi lại sau ${seconds}s` : "Gửi lại mã"}
              </button>
            </div>

            <SubmitButton type="submit" loading={status === "loading"}>
              {status === "loading" ? "Đang tạo tài khoản…" : "Hoàn tất đăng ký"}
            </SubmitButton>
          </form>

          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.9} />
            Mã xác thực giúp bảo vệ tài khoản của bạn.
          </div>
        </div>
      )}
    </div>
  );
}
