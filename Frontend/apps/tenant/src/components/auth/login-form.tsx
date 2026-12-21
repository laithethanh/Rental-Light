"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, type LoginInput } from "@repo/contracts";
import { ApiError, setAccessToken } from "@repo/api-client";
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  Loader2,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { PasswordField, TextField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { FormErrorBanner, useFormError } from "./form-error-banner";
import {
  TurnstileWidget,
  isTurnstileEnabled,
  type TurnstileWidgetHandle,
} from "./turnstile-widget";
import { extractValidationIssues, getApiErrorMessage, login } from "@/lib/auth-api";
import {
  forgotPasswordHref,
  nextIntentMessage,
  registerHref,
  safeInternalPath,
  safeLoginNextPath,
} from "@/lib/auth-redirect";
import { useSession } from "@/hooks/use-session";

const LOGIN_FIELDS = ["identifier", "password"] as const;

type LoginFieldName = (typeof LOGIN_FIELDS)[number];

const isLoginField = (value: string): value is LoginFieldName =>
  (LOGIN_FIELDS as readonly string[]).includes(value);

interface LoginFormProps {
  next?: string;
  registered?: boolean;
}

export function LoginForm({ next, registered }: LoginFormProps) {
  const router = useRouter();
  const session = useSession();
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const { formError, formErrorKey, setFormError } = useFormError();
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  const nextPath = safeInternalPath(next);
  const redirectTarget = safeLoginNextPath(next);

  useEffect(() => {
    if (status !== "success") return;

    const timer = window.setTimeout(() => {
      router.replace(redirectTarget);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [status, redirectTarget, router]);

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

      // Đồng bộ ngay với SessionProvider để header/portal cập nhật tức thì,
      // không cần tải lại trang.
      await session.refetch();

      form.reset();
      setTurnstileToken(null);
      turnstileRef.current?.reset();
      setStatus("success");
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

      setFormError(
        getApiErrorMessage(error, "Không thể đăng nhập. Vui lòng thử lại."),
      );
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
          Đang đưa bạn đến trang tiếp theo…
        </p>
        <div className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Vui lòng chờ trong giây lát
        </div>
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
          {nextPath
            ? nextIntentMessage(nextPath)
            : "Đăng nhập để tiếp tục quản lý việc thuê nhà của bạn."}
        </p>
      </header>

      {registered && (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden />
          <span>Tạo tài khoản thành công. Đăng nhập để bắt đầu sử dụng Rental Light.</span>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <FormErrorBanner message={formError} focusKey={formErrorKey} />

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
              href={forgotPasswordHref(nextPath)}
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
          href={registerHref(nextPath)}
          className="font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
        >
          Đăng ký ngay
        </Link>
      </p>

      <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.9} aria-hidden />
        Thông tin của bạn được bảo mật an toàn.
      </div>
    </div>
  );
}
