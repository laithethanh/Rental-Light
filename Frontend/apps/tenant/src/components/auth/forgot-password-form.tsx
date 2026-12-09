"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@repo/contracts";
import { ArrowLeft, ArrowRight, ShieldCheck, UserRound } from "lucide-react";
import { TextField } from "./form-field";
import { SubmitButton } from "./submit-button";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function ForgotPasswordForm() {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "loading">("idle");
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { identifier: "" },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setStatus("loading");
    await sleep(1100);
    router.push(`/reset-password?identifier=${encodeURIComponent(values.identifier)}`);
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
