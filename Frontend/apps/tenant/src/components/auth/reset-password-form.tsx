"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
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
import { cn } from "@/lib/utils";
import { passwordScoreMeta } from "@/lib/validation";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface ResetPasswordFormProps {
  identifier: string;
}

export function ResetPasswordForm({ identifier }: ResetPasswordFormProps) {
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [otp, setOtp] = useState("");
  const [seconds, setSeconds] = useState(60);
  const [sendingOtp, setSendingOtp] = useState(false);

  const channel = detectIdentifierType(identifier) === "email" ? "email" : "sms";
  const maskedTarget = maskTarget(channel, identifier);

  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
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

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const handleResend = async () => {
    if (seconds > 0 || sendingOtp) return;
    setSendingOtp(true);
    await sleep(900);
    setSendingOtp(false);
    setSeconds(60);
    setOtp("");
    form.setValue("otpCode", "", { shouldValidate: false });
  };

  const onSubmit = form.handleSubmit(async () => {
    setStatus("loading");
    await sleep(1400);
    setStatus("success");
  });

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
          href="/forgot-password"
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
          href="/login"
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
              . Mã có hiệu lực trong 5 phút.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-foreground">Mã xác thực</label>
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={seconds > 0 || sendingOtp}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary transition-colors hover:text-primary-hover disabled:cursor-not-allowed disabled:text-muted-foreground"
            >
              <RefreshCw className={cn("size-3.5", sendingOtp && "animate-spin")} />
              {seconds > 0 ? `Gửi lại sau ${seconds}s` : "Gửi lại mã"}
            </button>
          </div>
          <OtpField
            value={otp}
            onChange={(value) => {
              setOtp(value);
              form.setValue("otpCode", value, { shouldValidate: value.length === 6 });
            }}
            error={Boolean(errors.otpCode)}
            disabled={status === "loading"}
          />
          {errors.otpCode && (
            <p className="text-xs font-medium text-destructive">{errors.otpCode.message}</p>
          )}
        </div>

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
          href="/forgot-password"
          className="inline-flex items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Đổi số điện thoại / email
        </Link>
        <Link
          href="/login"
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
