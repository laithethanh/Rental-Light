import { zodResolver } from "@hookform/resolvers/zod";
import {
  ApiError,
  extractValidationIssues,
  getApiErrorMessage,
  setAccessToken,
} from "@repo/api-client";
import { loginSchema, type LoginInput } from "@repo/contracts";
import {
  AuthErrorBanner,
  AuthPasswordField,
  AuthSubmitButton,
  AuthTextField,
  TurnstileWidget,
  type TurnstileWidgetHandle,
} from "@repo/ui";
import { usePermissions, useSession } from "@repo/ui/vite";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  LockKeyhole,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "../components/auth/auth-shell";
import { login } from "../lib/auth-api";
import { firstAllowedPath } from "../lib/navigation";
import {
  isTurnstileEnabled,
  TURNSTILE_LOAD_ERROR_MESSAGE,
  TURNSTILE_REQUIRED_MESSAGE,
  TURNSTILE_SITE_KEY,
} from "../lib/turnstile";

const LOGIN_FIELDS = ["identifier", "password"] as const;

const isLoginField = (value: string): value is (typeof LOGIN_FIELDS)[number] =>
  (LOGIN_FIELDS as readonly string[]).includes(value);

interface LoginLocationState {
  from?: {
    pathname?: string;
    search?: string;
    hash?: string;
  };
}

function resolveRedirectTarget(state: unknown, fallback: string): string {
  const from = (state as LoginLocationState | null)?.from;
  const pathname = from?.pathname;

  if (
    !pathname ||
    !pathname.startsWith("/") ||
    pathname.startsWith("//") ||
    pathname === "/login"
  ) {
    return fallback;
  }

  return `${pathname}${from?.search ?? ""}${from?.hash ?? ""}`;
}

function describeLoginError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "AUTH_WRONG_PORTAL") {
      return "Tài khoản này không thuộc cổng quản trị nền tảng.";
    }

    if (error.code === "AUTH_ACCOUNT_LOCKED") {
      return "Tài khoản đang bị khoá. Vui lòng liên hệ bộ phận hỗ trợ để mở lại.";
    }

    if (error.code === "AUTH_INVALID_CREDENTIALS") {
      return "Số điện thoại/email hoặc mật khẩu chưa đúng. Vui lòng thử lại.";
    }

    if (error.code === "CAPTCHA_REQUIRED") {
      return TURNSTILE_REQUIRED_MESSAGE;
    }

    if (error.code === "CAPTCHA_FAILED") {
      return "Xác thực captcha không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.";
    }
  }

  return getApiErrorMessage(
    error,
    "Đăng nhập thất bại. Vui lòng kiểm tra kết nối và thử lại.",
  );
}

export function LoginPage() {
  const session = useSession();
  const permissions = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const defaultPath = firstAllowedPath(permissions.has) ?? "/";
  const redirectTarget = resolveRedirectTarget(location.state, defaultPath);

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
    if (status !== "success" || permissions.isLoading) return;

    const timer = window.setTimeout(
      () => navigate(redirectTarget, { replace: true }),
      720,
    );
    return () => window.clearTimeout(timer);
  }, [status, permissions.isLoading, navigate, redirectTarget]);

  if (session.status === "authenticated" && status !== "success") {
    if (permissions.isLoading) {
      return (
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-screen items-center justify-center bg-background px-4"
        >
          <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Đang kiểm tra quyền truy cập…
          </span>
        </div>
      );
    }

    return <Navigate to={redirectTarget} replace />;
  }

  const submit = async (values: LoginInput) => {
    setFormError(null);

    if (
      isTurnstileEnabled &&
      (turnstileToken === null || turnstileToken === "")
    ) {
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
        <div className="relative overflow-hidden rounded-[26px] border border-border/70 bg-card/85 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_28px_64px_-32px_rgba(15,23,42,0.32)] backdrop-blur-xl sm:p-8">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -top-24 -right-16 size-48 rounded-full bg-primary/10 blur-3xl"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute inset-x-8 top-0 h-24 overflow-hidden"
            aria-hidden
          >
            <span className="animate-auth-scan absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent" />
          </div>

          {status === "success" ? (
            <div
              role="status"
              aria-live="polite"
              className="animate-auth-pop py-8 text-center"
            >
              <div className="relative mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <span className="animate-auth-ping absolute inset-0 rounded-full bg-emerald-500/25" />
                <CheckCircle2
                  className="relative size-9"
                  strokeWidth={1.8}
                  aria-hidden
                />
              </div>
              <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-foreground">
                Đăng nhập thành công
              </h1>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
                Đang mở trung tâm điều hành…
              </p>
              <div className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Vui lòng chờ trong giây lát
              </div>
            </div>
          ) : (
            <>
              <header className="mb-6">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
                    <ShieldCheck
                      className="size-5"
                      strokeWidth={1.9}
                      aria-hidden
                    />
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background/60 px-3 py-1 text-[11px] font-medium text-muted-foreground">
                    <LockKeyhole
                      className="size-3.5 text-emerald-500"
                      strokeWidth={1.9}
                      aria-hidden
                    />
                    Khu vực bảo mật
                  </span>
                </div>

                <h1 className="text-[26px] leading-tight font-extrabold tracking-tight text-foreground">
                  Đăng nhập quản trị
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Dùng tài khoản quản trị viên để vào trung tâm điều hành nền
                  tảng.
                </p>
              </header>

              <form
                onSubmit={(event) => {
                  void form.handleSubmit(submit)(event);
                }}
                noValidate
                className="space-y-4"
              >
                <AuthErrorBanner message={formError} />

                <AuthTextField
                  id="identifier"
                  label="Tài khoản quản trị"
                  icon={UserRound}
                  placeholder="Email hoặc số điện thoại"
                  autoComplete="username"
                  autoFocus
                  error={errors.identifier?.message}
                  {...form.register("identifier")}
                />

                <AuthPasswordField
                  id="password"
                  label="Mật khẩu"
                  icon={Lock}
                  placeholder="Nhập mật khẩu"
                  autoComplete="current-password"
                  error={errors.password?.message}
                  {...form.register("password")}
                />

                <TurnstileWidget
                  ref={turnstileRef}
                  siteKey={TURNSTILE_SITE_KEY}
                  onToken={setTurnstileToken}
                  onError={() => setFormError(TURNSTILE_LOAD_ERROR_MESSAGE)}
                />

                <div className="pt-1">
                  <AuthSubmitButton loading={status === "loading"}>
                    {status === "loading" ? (
                      "Đang xác thực…"
                    ) : (
                      <>
                        Đăng nhập
                        <ArrowRight
                          className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden
                        />
                      </>
                    )}
                  </AuthSubmitButton>
                </div>
              </form>

              <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-border/60 bg-background/50 px-3.5 py-3">
                <ShieldCheck
                  className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  strokeWidth={1.9}
                  aria-hidden
                />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Chỉ tài khoản có quyền quản trị mới truy cập được. Thao tác
                  quản trị được ghi nhật ký.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </AuthShell>
  );
}
