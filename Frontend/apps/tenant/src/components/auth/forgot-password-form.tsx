"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, ArrowRight, MailCheck, ShieldCheck, UserRound } from "lucide-react";
import { TextField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { isValidIdentifier } from "@/lib/validation";

const forgotSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập số điện thoại hoặc email.")
    .refine(isValidIdentifier, "Số điện thoại hoặc email không hợp lệ."),
});

type ForgotValues = z.infer<typeof forgotSchema>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function ForgotPasswordForm() {
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const form = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { identifier: "" },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    setStatus("loading");
    await sleep(1100);
    setStatus("success");
  });

  if (status === "success") {
    return (
      <div className="animate-auth-pop text-center">
        <div className="relative mx-auto grid size-16 place-items-center rounded-full bg-primary/10 text-primary">
          <span className="animate-auth-ping absolute inset-0 rounded-full bg-primary/20" />
          <MailCheck className="relative size-9" strokeWidth={1.8} />
        </div>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight">Kiểm tra tin nhắn của bạn</h1>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
          Nếu tài khoản tồn tại, mã đặt lại mật khẩu đã được gửi tới số điện thoại hoặc email của
          bạn.
        </p>
        <Link
          href="/login"
          className="mt-7 inline-flex h-10 items-center justify-center rounded-xl border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
        >
          Về trang đăng nhập
        </Link>
      </div>
    );
  }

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
