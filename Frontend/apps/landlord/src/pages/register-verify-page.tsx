import {
  ApiError,
  formatRetryAfter,
  getApiErrorMessage,
  setAccessToken,
} from "@repo/api-client";
import { DevOtpHint, TurnstileWidget, useCountdown, type TurnstileWidgetHandle } from "@repo/ui";
import { useSession } from "@repo/ui/vite";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { AuthShell } from "../components/auth/auth-shell";
import {
  FormErrorBanner,
  StepIndicator,
  SubmitButton,
} from "../components/auth/feedback";
import { OtpInput } from "../components/auth/otp-input";
import { useRegisterFlow } from "../components/auth/register-flow-context";
import { cn } from "../lib/cn";
import { getErrorMessage } from "../lib/errors";
import {
  registerHref,
  safeInternalPath,
  safeNextPath,
} from "../lib/auth-redirect";
import {
  login,
  registerLandlord,
  requestRegistrationOtp,
} from "../lib/auth-api";
import {
  isTurnstileEnabled,
  TURNSTILE_LOAD_ERROR_MESSAGE,
  TURNSTILE_REQUIRED_MESSAGE,
  TURNSTILE_SITE_KEY,
} from "../lib/turnstile";

const OTP_ERROR_CODES = new Set([
  "OTP_INVALID",
  "OTP_EXPIRED",
  "OTP_TOO_MANY_ATTEMPTS",
]);

const waitLabel = (seconds: number): string =>
  seconds >= 60 ? `${Math.ceil(seconds / 60)} phút` : `${seconds} giây`;

export function RegisterVerifyPage() {
  const session = useSession();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { pending, hydrated, setPending, clearPending } = useRegisterFlow();

  const nextParam = safeInternalPath(searchParams.get("next"));
  const effectiveNext = pending?.next ?? nextParam;

  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [registeredName, setRegisteredName] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const resendingRef = useRef(false);
  const verifyingRef = useRef(false);

  const { secondsLeft, restart: restartResendCountdown } = useCountdown(
    pending?.resendAfter ?? 0,
    { startedAt: pending?.sentAt, seedFromStartedAt: true },
  );

  const pendingDevCode = pending?.devCode;
  useEffect(() => {
    if (pendingDevCode === undefined) return;
    setOtp(pendingDevCode);
    setOtpError(undefined);
  }, [pendingDevCode]);

  const resetTurnstile = () => {
    setTurnstileToken(null);
    turnstileRef.current?.reset();
  };

  const ensureTurnstile = (): string | null => {
    if (!isTurnstileEnabled) return "";

    if (turnstileToken === null || turnstileToken === "") {
      setFormError(TURNSTILE_REQUIRED_MESSAGE);
      return null;
    }

    return turnstileToken;
  };

  const handleResend = async () => {
    if (pending === null || secondsLeft > 0 || resendingRef.current) return;
    resendingRef.current = true;

    try {
      setFormError(null);

      const token = ensureTurnstile();
      if (token === null) return;

      setSendingOtp(true);

      try {
        const result = await requestRegistrationOtp({
          channel: pending.otpChannel,
          phone: pending.phone,
          email: pending.email,
          turnstileToken: token,
        });

        setPending({
          ...pending,
          targetMasked: result.targetMasked,
          expiresIn: result.expiresIn,
          resendAfter: result.resendAfter,
          sentAt: Date.now(),
          devCode: result.devCode,
        });
        restartResendCountdown(result.resendAfter);
        setOtp(result.devCode ?? "");
        setOtpError(undefined);
      } catch (otpError) {
        if (otpError instanceof ApiError && otpError.retryAfterSeconds !== undefined) {
          restartResendCountdown(otpError.retryAfterSeconds);
        }
        setFormError(
          getApiErrorMessage(
            otpError,
            "Không thể gửi lại mã xác thực đăng ký. Vui lòng thử lại.",
          ),
        );
      } finally {
        setSendingOtp(false);
        resetTurnstile();
      }
    } finally {
      resendingRef.current = false;
    }
  };

  const handleVerify = async () => {
    if (pending === null || verifyingRef.current) return;

    if (!/^\d{6}$/.test(otp)) {
      setOtpError("Vui lòng nhập đủ 6 chữ số của mã xác thực.");
      return;
    }

    verifyingRef.current = true;
    setOtpError(undefined);
    setFormError(null);
    setStatus("loading");

    const current = pending;

    try {
      await registerLandlord({
        fullName: current.fullName,
        phone: current.phone,
        email: current.email,
        password: current.password,
        confirmPassword: current.password,
        otpCode: otp,
        otpChannel: current.otpChannel,
      });

      setRegisteredName(current.fullName);
      setStatus("success");

      const target = safeNextPath(current.next ?? nextParam);

      // Backend không trả token khi đăng ký, nên tự đăng nhập bằng thông tin
      // vừa tạo để vào thẳng bảng điều khiển. Nếu thất bại (vd bắt captcha),
      // quay về trang đăng nhập kèm thông báo thành công.
      try {
        const result = await login({
          identifier: current.phone,
          password: current.password,
          turnstileToken: turnstileToken ?? "",
        });

        setAccessToken(result.tokens.accessToken);
        await session.refetch();
        clearPending();
        navigate(target, { replace: true });
      } catch {
        clearPending();
        const params = new URLSearchParams({ registered: "1", next: target });
        navigate(`/login?${params.toString()}`, { replace: true });
      }
    } catch (registerError) {
      setStatus("idle");

      if (
        registerError instanceof ApiError &&
        registerError.code !== undefined &&
        OTP_ERROR_CODES.has(registerError.code)
      ) {
        if (
          registerError.code === "OTP_EXPIRED" ||
          registerError.code === "OTP_TOO_MANY_ATTEMPTS"
        ) {
          setPending({ ...current, sentAt: 0 });
          restartResendCountdown(0);
        }
        setOtpError(
          getErrorMessage(
            registerError,
            "Mã xác thực không hợp lệ. Vui lòng kiểm tra lại.",
          ),
        );
        return;
      }

      setFormError(
        getApiErrorMessage(
          registerError,
          "Không thể xác thực đăng ký. Vui lòng kiểm tra kết nối và thử lại.",
        ),
      );
    } finally {
      verifyingRef.current = false;
    }
  };

  if (status === "success") {
    return (
      <AuthShell>
        <div className="animate-auth-rise mx-auto w-full max-w-[560px]">
          <div className="animate-auth-pop rounded-2xl border border-border/70 bg-card/85 p-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_28px_64px_-32px_rgba(15,23,42,0.32)] backdrop-blur-xl sm:p-8">
            <div className="relative mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <span className="animate-auth-ping absolute inset-0 rounded-full bg-emerald-500/25" />
              <CheckCircle2 className="relative size-9" strokeWidth={1.8} aria-hidden />
            </div>
            <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-foreground">
              Tạo tài khoản thành công
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
              Chào mừng {registeredName}! Tài khoản chủ trọ của bạn đã sẵn sàng.
            </p>
            <div className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Đang đưa bạn vào bảng điều khiển…
            </div>
          </div>
        </div>
      </AuthShell>
    );
  }

  if (pending === null) {
    if (hydrated) {
      return <Navigate to={registerHref(nextParam)} replace />;
    }

    return (
      <AuthShell>
        <div className="rounded-2xl border border-border/70 bg-card/85 p-8 text-center text-sm text-muted-foreground backdrop-blur-xl">
          Đang tải thông tin đăng ký…
        </div>
      </AuthShell>
    );
  }

  const channelLabel = pending.otpChannel === "email" ? "email" : "tin nhắn SMS";

  return (
    <AuthShell>
      <div className="animate-auth-rise mx-auto w-full max-w-[560px]">
        <div className="relative rounded-2xl border border-border/70 bg-card/85 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_28px_64px_-32px_rgba(15,23,42,0.32)] backdrop-blur-xl sm:p-8">
          <div className="mb-6">
            <StepIndicator steps={["Thông tin", "Xác thực"]} current={1} />
          </div>

          <button
            type="button"
            onClick={() => navigate(registerHref(effectiveNext))}
            className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Sửa thông tin
          </button>

          <header className="mb-5">
            <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <KeyRound className="size-6" strokeWidth={1.8} aria-hidden />
            </div>
            <h1 className="text-[26px] leading-tight font-extrabold tracking-tight text-foreground">
              Xác thực tài khoản
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Nhập mã gồm 6 chữ số vừa gửi tới{" "}
              <span className="font-semibold text-foreground">
                {pending.targetMasked}
              </span>{" "}
              qua {channelLabel}.
            </p>
          </header>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleVerify();
            }}
            className="space-y-4"
            noValidate
          >
            <FormErrorBanner message={formError} />

            <div className="space-y-2">
              <OtpInput
                value={otp}
                onChange={(next) => {
                  setOtp(next);
                  if (otpError) setOtpError(undefined);
                }}
                disabled={status === "loading"}
                invalid={Boolean(otpError)}
                autoFocus
              />
              {pending.devCode ? <DevOtpHint code={pending.devCode} /> : null}
              {otpError ? (
                <p role="alert" className="text-center text-xs font-medium text-destructive">
                  {otpError}
                </p>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-3.5" aria-hidden />
                Mã có hiệu lực {waitLabel(pending.expiresIn)}
              </span>
              {secondsLeft > 0 ? (
                <span>Gửi lại sau {formatRetryAfter(secondsLeft)}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleResend()}
                  disabled={sendingOtp}
                  className="inline-flex items-center gap-1.5 font-semibold text-primary transition-colors hover:text-primary-hover hover:underline disabled:opacity-60"
                >
                  <RefreshCw className={cn("size-3.5", sendingOtp && "animate-spin")} aria-hidden />
                  {sendingOtp ? "Đang gửi…" : "Gửi lại mã"}
                </button>
              )}
            </div>

            <TurnstileWidget
              ref={turnstileRef}
              siteKey={TURNSTILE_SITE_KEY}
              onToken={setTurnstileToken}
              onError={() => setFormError(TURNSTILE_LOAD_ERROR_MESSAGE)}
            />

            {isTurnstileEnabled ? (
              <p className="text-center text-xs text-muted-foreground">
                Hoàn tất captcha để được tự động đăng nhập sau khi xác thực.
              </p>
            ) : null}

            <div className="pt-1">
              <SubmitButton loading={status === "loading"}>
                {status === "loading" ? (
                  "Đang xác thực…"
                ) : (
                  <>
                    Hoàn tất đăng ký
                    <ArrowRight className="size-4" aria-hidden />
                  </>
                )}
              </SubmitButton>
            </div>
          </form>

          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/40 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
            <BadgeCheck
              className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden
            />
            <p>
              Sau khi xác thực, tài khoản của bạn sẵn sàng để tạo nhà trọ đầu
              tiên và gửi duyệt tin đăng.
            </p>
          </div>
        </div>
      </div>
    </AuthShell>
  );
}
