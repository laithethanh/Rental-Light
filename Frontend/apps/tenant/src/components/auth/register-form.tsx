"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, Lock, Mail, MessageSquare, Phone, UserRound } from "lucide-react";
import { PasswordField, TextField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { RegisterSteps } from "./register-steps";
import { FormErrorBanner, useFormError } from "./form-error-banner";
import {
  TurnstileWidget,
  isTurnstileEnabled,
  type TurnstileWidgetHandle,
} from "./turnstile-widget";
import { cn } from "@/lib/utils";
import { tenantRegisterSchema } from "@repo/contracts";
import { ApiError } from "@repo/api-client";
import { passwordScore, passwordScoreMeta } from "@/lib/validation";
import {
  extractValidationIssues,
  getApiErrorMessage,
  requestRegistrationOtp,
} from "@/lib/auth-api";
import { loginHref, registerVerifyHref, safeInternalPath } from "@/lib/auth-redirect";
import { isSmsOtpEnabled } from "@/lib/sms-otp";
import { useRegisterFlow } from "./register-flow-context";

const DEFAULT_OTP_CHANNEL = isSmsOtpEnabled ? "sms" : "email";
const OTP_CHANNEL_OPTIONS = [
  ...(isSmsOtpEnabled
    ? ([{ value: "sms", label: "SMS", icon: MessageSquare }] as const)
    : []),
  { value: "email", label: "Email", icon: Mail },
] as const;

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

interface RegisterFormProps {
  next?: string;
}

export function RegisterForm({ next }: RegisterFormProps) {
  const router = useRouter();
  const { pending, setPending } = useRegisterFlow();
  const nextPath = safeInternalPath(next) ?? pending?.next;
  const { formError, formErrorKey, setFormError } = useFormError();
  const [sendingOtp, setSendingOtp] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const submittingRef = useRef(false);

  const initialOtpChannel =
    pending?.otpChannel === "sms" && !isSmsOtpEnabled
      ? "email"
      : (pending?.otpChannel ?? DEFAULT_OTP_CHANNEL);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      fullName: pending?.fullName ?? "",
      phone: pending?.phone ?? "",
      email: pending?.email ?? "",
      password: pending?.password ?? "",
      confirmPassword: pending?.password ?? "",
      otpChannel: initialOtpChannel,
      acceptTerms: pending !== null,
    },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  const password = useWatch({ control: form.control, name: "password" }) ?? "";
  const channel = useWatch({ control: form.control, name: "otpChannel" }) ?? DEFAULT_OTP_CHANNEL;
  const score = passwordScore(password);
  const scoreMeta = passwordScoreMeta[score];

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
      setFormError(
        getApiErrorMessage(
          error,
          "Không thể tiếp tục đăng ký. Vui lòng thử lại.",
        ),
      );
    }
  };

  const handleContinue = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;

    try {
      setFormError(undefined);

      const valid = await form.trigger([...REGISTER_FIELDS]);
      if (!valid) return;

      const values = form.getValues();

      // OTP gắn với số điện thoại/email, không gắn với họ tên hay mật khẩu.
      const otpTargetMatches =
        pending !== null &&
        pending.phone === values.phone &&
        pending.email === values.email &&
        pending.otpChannel === values.otpChannel;

      const elapsedMs =
        pending !== null ? Date.now() - pending.sentAt : Number.POSITIVE_INFINITY;

      // Chỉ tái sử dụng OTP khi còn hiệu lực VÀ vẫn đang trong thời gian chờ gửi lại.
      // Hết thời gian chờ thì gửi OTP mới để bộ đếm luôn bắt đầu lại rõ ràng.
      const canReusePendingOtp =
        otpTargetMatches &&
        pending !== null &&
        elapsedMs < pending.expiresIn * 1000 &&
        elapsedMs < pending.resendAfter * 1000;

      if (canReusePendingOtp && pending !== null) {
        // Giữ OTP đang hiệu lực nhưng cập nhật họ tên/mật khẩu người dùng vừa sửa.
        setPending({
          ...pending,
          fullName: values.fullName,
          password: values.password,
          next: nextPath,
        });
        router.push(registerVerifyHref(nextPath));
        return;
      }

      if (isTurnstileEnabled && (turnstileToken === null || turnstileToken === "")) {
        setFormError("Vui lòng hoàn tất xác thực captcha.");
        return;
      }

      setSendingOtp(true);
      try {
        const result = await requestRegistrationOtp({
          channel: values.otpChannel,
          phone: values.phone,
          email: values.email,
          turnstileToken: turnstileToken ?? "",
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

        router.push(registerVerifyHref(nextPath));
      } catch (error) {
        // Server vẫn còn cooldown (lệch đồng hồ): OTP cũ vẫn dùng được, vào trang
        // xác thực để hiển thị nốt thời gian chờ thay vì báo lỗi khó hiểu.
        if (
          error instanceof ApiError &&
          error.code === "OTP_RESEND_TOO_SOON" &&
          otpTargetMatches &&
          pending !== null
        ) {
          setPending({
            ...pending,
            fullName: values.fullName,
            password: values.password,
            next: nextPath,
          });
          router.push(registerVerifyHref(nextPath));
          return;
        }

        applyServerIssues(error, values.otpChannel === "sms" ? "phone" : "email");
      } finally {
        setSendingOtp(false);
        setTurnstileToken(null);
        turnstileRef.current?.reset();
      }
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <div>
      <RegisterSteps step={1} />

      <div className="animate-in fade-in slide-in-from-right-3 duration-500">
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
          <FormErrorBanner message={formError} focusKey={formErrorKey} />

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
            <p className="text-sm font-semibold text-foreground">
              Nhận mã xác thực qua
              <span aria-hidden className="ml-0.5 text-destructive">*</span>
            </p>
            <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-border bg-muted p-1">
              {OTP_CHANNEL_OPTIONS.map((option) => {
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
                aria-invalid={errors.acceptTerms ? true : undefined}
                aria-describedby={errors.acceptTerms ? "acceptTerms-error" : undefined}
                className="mt-0.5 size-4 shrink-0 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                {...form.register("acceptTerms")}
              />
              <span>
                Tôi đồng ý với{" "}
                <Link href="/dieu-khoan" className="font-semibold text-primary hover:underline">
                  Điều khoản
                </Link>{" "}
                và{" "}
                <Link
                  href="/chinh-sach-bao-mat"
                  className="font-semibold text-primary hover:underline"
                >
                  Chính sách bảo mật
                </Link>
                .
                <span aria-hidden className="ml-0.5 text-destructive">*</span>
              </span>
            </label>
            {errors.acceptTerms && (
              <p id="acceptTerms-error" role="alert" className="text-xs font-medium text-destructive">
                {errors.acceptTerms.message}
              </p>
            )}
          </div>

          <TurnstileWidget
            ref={turnstileRef}
            onToken={setTurnstileToken}
            onError={() => setFormError("Không tải được captcha, vui lòng tải lại trang.")}
          />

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
            href={loginHref(nextPath)}
            className="font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
          >
            Đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
}
