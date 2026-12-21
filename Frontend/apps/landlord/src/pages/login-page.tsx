import { zodResolver } from "@hookform/resolvers/zod";
import {
  ApiError,
  extractValidationIssues,
  getApiErrorMessage,
  setAccessToken,
} from "@repo/api-client";
import { loginSchema, type LoginInput } from "@repo/contracts";
import { TurnstileWidget, type TurnstileWidgetHandle } from "@repo/ui";
import { useSession } from "@repo/ui/vite";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AuthShell } from "../components/auth/auth-shell";
import { FormErrorBanner, SubmitButton } from "../components/auth/feedback";
import { PasswordField, TextField } from "../components/auth/field";
import {
  forgotPasswordHref,
  registerHref,
  safeInternalPath,
  safeLoginNextPath,
} from "../lib/auth-redirect";
import { login } from "../lib/auth-api";
import {
  isTurnstileEnabled,
  TURNSTILE_LOAD_ERROR_MESSAGE,
  TURNSTILE_REQUIRED_MESSAGE,
  TURNSTILE_SITE_KEY,
} from "../lib/turnstile";

interface LoginLocationState {
  registered?: boolean;
}

const LOGIN_FIELDS = ["identifier", "password"] as const;

const isLoginField = (value: string): value is (typeof LOGIN_FIELDS)[number] =>
  (LOGIN_FIELDS as readonly string[]).includes(value);

function describeLoginError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "AUTH_WRONG_PORTAL") {
      return "Tài khoản này không thuộc cổng chủ trọ.";
    }

    if (error.code === "AUTH_ACCOUNT_LOCKED") {
      return "Tài khoản đang bị khoá. Vui lòng liên hệ bộ phận hỗ trợ để mở lại.";
    }

    if (error.code === "AUTH_INVALID_CREDENTIALS") {
      return "Số điện thoại/email hoặc mật khẩu chưa đúng. Vui lòng thử lại.";
    }
  }

  return getApiErrorMessage(
    error,
    "Đăng nhập thất bại. Vui lòng kiểm tra kết nối và thử lại.",
  );
}

export function LoginPage() {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const nextPath = safeInternalPath(searchParams.get("next"));
  const redirectTarget = safeLoginNextPath(nextPath);
  const registered =
    (location.state as LoginLocationState | null)?.registered === true ||
    searchParams.get("registered") === "1";

  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [formError, setFormError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
    mode: "onTouched",
  });

  const { errors } = form.formState;

  useEffect(() => {
    if (status !== "success") return;

    const timer = window.setTimeout(
      () => navigate(redirectTarget, { replace: true }),
      720,
    );
    return () => window.clearTimeout(timer);
  }, [status, navigate, redirectTarget]);

  if (session.status === "authenticated") {
    return <Navigate to={redirectTarget} replace />;
  }

  const submit = async (values: LoginInput) => {
    setFormError(null);

    if (isTurnstileEnabled && (turnstileToken === null || turnstileToken === "")) {
      setFormError(TURNSTILE_REQUIRED_MESSAGE);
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

      setFormError(describeLoginError(error));
    }
  };

  return (
    <AuthShell>
      <div className="animate-auth-rise mx-auto w-full max-w-[430px]">
        <div className="relative rounded-2xl border border-border/70 bg-card/85 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_28px_64px_-32px_rgba(15,23,42,0.32)] backdrop-blur-xl sm:p-8">
          {status === "success" ? (
            <div className="animate-auth-pop py-8 text-center">
              <div className="relative mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <span className="animate-auth-ping absolute inset-0 rounded-full bg-emerald-500/25" />
                <CheckCircle2 className="relative size-9" strokeWidth={1.8} aria-hidden />
              </div>
              <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-foreground">
                Đăng nhập thành công
              </h1>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
                Đang mở bảng điều khiển nhà trọ của bạn…
              </p>
              <div className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Vui lòng chờ trong giây lát
              </div>
            </div>
          ) : (
            <>
              <header className="mb-6">
                <h1 className="text-[26px] leading-tight font-extrabold tracking-tight text-foreground">
                  Chào mừng trở lại
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Đăng nhập để tiếp tục quản lý phòng, hợp đồng và hoá đơn của
                  nhà trọ.
                </p>
              </header>

              {registered ? (
                <div
                  role="status"
                  className="animate-auth-fade mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300"
                >
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden />
                  <span>Tạo tài khoản thành công. Đăng nhập để bắt đầu sử dụng.</span>
                </div>
              ) : null}

              <form
                onSubmit={form.handleSubmit(submit)}
                noValidate
                className="space-y-4"
              >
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
                      to={forgotPasswordHref(nextPath)}
                      className="text-xs font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
                    >
                      Quên mật khẩu?
                    </Link>
                  }
                  {...form.register("password")}
                />

                <TurnstileWidget
                  ref={turnstileRef}
                  siteKey={TURNSTILE_SITE_KEY}
                  onToken={setTurnstileToken}
                  onError={() => setFormError(TURNSTILE_LOAD_ERROR_MESSAGE)}
                />

                <div className="pt-1">
                  <SubmitButton loading={status === "loading"}>
                    {status === "loading" ? (
                      "Đang đăng nhập…"
                    ) : (
                      <>
                        Đăng nhập
                        <ArrowRight
                          className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden
                        />
                      </>
                    )}
                  </SubmitButton>
                </div>
              </form>

              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center" aria-hidden>
                  <span className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-card px-3 text-muted-foreground">hoặc</span>
                </div>
              </div>

              <p className="text-center text-sm text-muted-foreground">
                Chưa có tài khoản chủ trọ?{" "}
                <Link
                  to={registerHref(nextPath)}
                  className="font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
                >
                  Đăng ký ngay
                </Link>
              </p>

              <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck
                  className="size-4 text-emerald-600 dark:text-emerald-400"
                  strokeWidth={1.9}
                  aria-hidden
                />
                Phiên đăng nhập được mã hoá và bảo vệ.
              </div>
            </>
          )}
        </div>
      </div>
    </AuthShell>
  );
}
