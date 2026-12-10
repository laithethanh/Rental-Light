"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, type LoginInput } from "@repo/contracts";
import { ApiError, clearAuth, setAccessToken } from "@repo/api-client";
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, UserRound } from "lucide-react";
import { PasswordField, TextField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { FormErrorBanner } from "./form-error-banner";
import {
  TurnstileWidget,
  isTurnstileEnabled,
  type TurnstileWidgetHandle,
} from "./turnstile-widget";
import { extractValidationIssues, getApiErrorMessage, login } from "@/lib/auth-api";

const LOGIN_FIELDS = ["identifier", "password"] as const;

type LoginFieldName = (typeof LOGIN_FIELDS)[number];

const isLoginField = (value: string): value is LoginFieldName =>
  (LOGIN_FIELDS as readonly string[]).includes(value);

export function LoginForm() {
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [formError, setFormError] = useState<string | undefined>();
  const [fullName, setFullName] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  const submit = async (values: LoginInput) => {
    setFormError(undefined);

    if (isTurnstileEnabled && (turnstileToken === null || turnstileToken === "")) {
      setFormError("Vui lòng hoàn tất xác thực captcha.");
      return;
    }

    setStatus("loading");

    try {
      const result = await login({
        identifier: values.identifier,
        password: values.password,
        turnstileToken: turnstileToken ?? "",
      });

      setAccessToken(result.tokens.accessToken);
      setFullName(result.user.fullName);
      setStatus("success");
      form.reset();
      setTurnstileToken(null);
      turnstileRef.current?.reset();
    } catch (error) {
      setStatus("idle");
      turnstileRef.current?.reset();

      if (error instanceof ApiError) {
        for (const issue of extractValidationIssues(error)) {
          if (isLoginField(issue.path)) {
            form.setError(issue.path, { message: issue.message });
          }
        }
      }

      setFormError(getApiErrorMessage(error));
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void form.handleSubmit(submit)(event);
  };

  if (status === "success") {
    return (
      <div className="animate-auth-pop text-center">
        <div className="relative mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <span className="animate-auth-ping absolute inset-0 rounded-full bg-emerald-500/30" />
          <CheckCircle2 className="relative size-9" strokeWidth={1.8} />
        </div>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight">Đăng nhập thành công</h1>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
          Chào mừng trở lại{fullName ? `, ${fullName}` : ""}! Bạn đã đăng nhập vào tài khoản người
          thuê.
        </p>
        <button
          type="button"
          onClick={() => {
            clearAuth();
            setStatus("idle");
            setFullName("");
          }}
          className="mt-7 inline-flex h-10 items-center justify-center rounded-xl border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
        >
          Đăng nhập tài khoản khác
        </button>
      </div>
    );
  }

  return (
    <div className="animate-in fade-in slide-in-from-bottom-3 duration-500">
      <header className="mb-8">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[28px]">
          Chào mừng trở lại
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Đăng nhập để tiếp tục quản lý việc thuê trọ của bạn.
        </p>
      </header>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <FormErrorBanner message={formError} />

        <TextField
          id="identifier"
          label="Số điện thoại hoặc email"
          icon={UserRound}
          placeholder="0912 345 678 hoặc ban@email.com"
          autoComplete="username"
          error={errors.identifier?.message}
          {...form.register("identifier")}
        />

        <PasswordField
          id="password"
          label="Mật khẩu"
          icon={Lock}
          placeholder="Nhập mật khẩu"
          autoComplete="current-password"
          error={errors.password?.message}
          action={
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
            >
              Quên mật khẩu?
            </Link>
          }
          {...form.register("password")}
        />

        <TurnstileWidget
          ref={turnstileRef}
          onToken={setTurnstileToken}
          onError={() => setFormError("Không tải được captcha, vui lòng tải lại trang.")}
        />

        <div className="pt-1">
          <SubmitButton type="submit" loading={status === "loading"}>
            {status === "loading" ? (
              "Đang đăng nhập…"
            ) : (
              <>
                Đăng nhập
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </>
            )}
          </SubmitButton>
        </div>
      </form>

      <div className="relative my-6">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs">
          <span className="bg-background px-3 text-muted-foreground">hoặc</span>
        </div>
      </div>

      <p className="text-center text-sm text-muted-foreground">
        Chưa có tài khoản?{" "}
        <Link
          href="/register"
          className="font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
        >
          Đăng ký ngay
        </Link>
      </p>

      <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.9} />
        Thông tin của bạn được bảo mật an toàn.
      </div>
    </div>
  );
}
