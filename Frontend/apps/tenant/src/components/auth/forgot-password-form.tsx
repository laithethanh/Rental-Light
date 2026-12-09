"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@repo/contracts";
import { ApiError } from "@repo/api-client";
import { AlertCircle, ArrowLeft, ArrowRight, ShieldCheck, UserRound } from "lucide-react";
import { TextField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { extractValidationIssues, getApiErrorMessage, requestPasswordReset } from "@/lib/auth-api";

export function ForgotPasswordForm() {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "loading">("idle");
  const [formError, setFormError] = useState<string | undefined>();
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { identifier: "" },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(undefined);
    setStatus("loading");

    try {
      const result = await requestPasswordReset({ identifier: values.identifier });
      const params = new URLSearchParams({
        identifier: values.identifier,
        expiresIn: String(result.expiresIn),
        resendAfter: String(result.resendAfter),
      });
      router.push(`/reset-password?${params.toString()}`);
    } catch (error) {
      setStatus("idle");

      if (error instanceof ApiError) {
        for (const issue of extractValidationIssues(error)) {
          if (issue.path === "identifier") {
            form.setError("identifier", { message: issue.message });
          }
        }
      }

      setFormError(getApiErrorMessage(error));
    }
  });

  return (
    <div className="animate-in fade-in slide-in-from-bottom-3 duration-500">
      <header className="mb-8">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[28px]">
          Quên mật khẩu?
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Nhập số điện thoại hoặc email để nhận mã đặt lại mật khẩu.
        </p>
      </header>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
            <span>{formError}</span>
          </div>
        ) : null}

        <TextField
          id="identifier"
          label="Số điện thoại hoặc email"
          icon={UserRound}
          placeholder="0912 345 678 hoặc ban@email.com"
          autoComplete="username"
          error={errors.identifier?.message}
          {...form.register("identifier")}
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
        href="/login"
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
