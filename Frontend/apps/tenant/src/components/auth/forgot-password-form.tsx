"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@repo/contracts";
import { ApiError } from "@repo/api-client";
import { ArrowLeft, ArrowRight, ShieldCheck, UserRound } from "lucide-react";
import { TextField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { FormErrorBanner, useFormError } from "./form-error-banner";
import {
  TurnstileWidget,
  isTurnstileEnabled,
  type TurnstileWidgetHandle,
} from "./turnstile-widget";
import {
  extractValidationIssues,
  getApiErrorMessage,
  PASSWORD_RESET_OTP_PURPOSE,
  requestPasswordReset,
  resolveOtpSentAt,
} from "@/lib/auth-api";
import { loginHref, safeInternalPath } from "@/lib/auth-redirect";
import { isSmsOtpEnabled } from "@/lib/sms-otp";

interface ForgotPasswordFormProps {
  next?: string;
}

export function ForgotPasswordForm({ next }: ForgotPasswordFormProps) {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "loading">("idle");
  const { formError, formErrorKey, setFormError } = useFormError();
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const submittingRef = useRef(false);
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { identifier: "" },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  const submit = async (values: ForgotPasswordInput) => {
    if (submittingRef.current) return;
    submittingRef.current = true;

    try {
      setFormError(undefined);

      if (!isSmsOtpEnabled && !values.identifier.includes("@")) {
        form.setError("identifier", {
          message: "Vui lòng nhập email để nhận mã xác thực.",
        });
        return;
      }

      if (isTurnstileEnabled && (turnstileToken === null || turnstileToken === "")) {
        setFormError("Vui lòng hoàn tất xác thực captcha.");
        return;
      }

      setStatus("loading");

      try {
        const result = await requestPasswordReset({
          identifier: values.identifier,
          turnstileToken: turnstileToken ?? "",
        });
        const params = new URLSearchParams({
          identifier: values.identifier,
          expiresIn: String(result.expiresIn),
          resendAfter: String(result.resendAfter),
          sentAt: String(
            resolveOtpSentAt(PASSWORD_RESET_OTP_PURPOSE, values.identifier, result),
          ),
        });

        const target = safeInternalPath(next);
        if (target !== undefined) {
          params.set("next", target);
        }

        router.push(`/reset-password?${params.toString()}`);
      } catch (error) {
        if (error instanceof ApiError) {
          for (const issue of extractValidationIssues(error)) {
            if (issue.path === "identifier") {
              form.setError("identifier", { message: issue.message });
            }
          }
        }

        setFormError(
          getApiErrorMessage(
            error,
            "Không thể gửi mã đặt lại mật khẩu. Vui lòng thử lại.",
          ),
        );
      } finally {
        // Trả form về trạng thái nghỉ và làm mới captcha trước khi rời trang,
        // tránh việc quay lại vẫn thấy nút bị kẹt ở "Đang gửi mã".
        setStatus("idle");
        setTurnstileToken(null);
        turnstileRef.current?.reset();
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void form.handleSubmit(submit)(event);
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-3 duration-500">
      <header className="mb-8">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[28px]">
          Quên mật khẩu?
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {isSmsOtpEnabled
            ? "Nhập số điện thoại hoặc email để nhận mã đặt lại mật khẩu."
            : "Nhập email để nhận mã đặt lại mật khẩu."}
        </p>
      </header>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <FormErrorBanner message={formError} focusKey={formErrorKey} />

        <TextField
          id="identifier"
          label={isSmsOtpEnabled ? "Số điện thoại hoặc email" : "Email"}
          icon={UserRound}
          placeholder={isSmsOtpEnabled ? "0912 345 678 hoặc ban@email.com" : "ban@email.com"}
          autoComplete="username"
          error={errors.identifier?.message}
          {...form.register("identifier")}
        />

        <TurnstileWidget
          ref={turnstileRef}
          onToken={setTurnstileToken}
          onError={() => setFormError("Không tải được captcha, vui lòng tải lại trang.")}
        />

        <div className="pt-1">
          <SubmitButton type="submit" loading={status === "loading"}>
            {status === "loading" ? (
              "Đang gửi mã…"
            ) : (
              <>
                Gửi mã đặt lại
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </>
            )}
          </SubmitButton>
        </div>
      </form>

      <Link
        href={loginHref(next)}
        className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Quay lại đăng nhập
      </Link>

      <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.9} />
        Chúng tôi không bao giờ chia sẻ thông tin của bạn.
      </div>
    </div>
  );
}
