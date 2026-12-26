import { zodResolver } from "@hookform/resolvers/zod";
import {
  ApiError,
  extractValidationIssues,
  getApiErrorMessage,
  PASSWORD_RESET_OTP_PURPOSE,
  resolveOtpSentAt,
} from "@repo/api-client";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@repo/contracts";
import { TurnstileWidget, type TurnstileWidgetHandle } from "@repo/ui";
import { ArrowLeft, ArrowRight, KeyRound } from "lucide-react";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthShell } from "../components/auth/auth-shell";
import {
  FormErrorBanner,
  StepIndicator,
  SubmitButton,
} from "../components/auth/feedback";
import { TextField } from "../components/auth/field";
import { loginHref, resetPasswordHref, safeInternalPath } from "../lib/auth-redirect";
import { requestPasswordReset } from "../lib/auth-api";
import { isSmsOtpEnabled } from "../lib/sms-otp";
import {
  isTurnstileEnabled,
  TURNSTILE_LOAD_ERROR_MESSAGE,
  TURNSTILE_REQUIRED_MESSAGE,
  TURNSTILE_SITE_KEY,
} from "../lib/turnstile";

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = safeInternalPath(searchParams.get("next"));

  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const submittingRef = useRef(false);

  const requestForm = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { identifier: "" },
    mode: "onTouched",
  });

  const resetTurnstile = () => {
    setTurnstileToken(null);
    turnstileRef.current?.reset();
  };

  const ensureTurnstile = (): string | null => {
    if (!isTurnstileEnabled) return "";

    if (turnstileToken === null || turnstileToken === "") {
      setError(TURNSTILE_REQUIRED_MESSAGE);
      return null;
    }

    return turnstileToken;
  };

  const onRequest = requestForm.handleSubmit(async (values) => {
    if (submittingRef.current) return;

    setError(null);

    if (!isSmsOtpEnabled && !values.identifier.includes("@")) {
      requestForm.setError("identifier", {
        message: "Vui lòng nhập email để nhận mã xác thực.",
      });
      return;
    }

    const token = ensureTurnstile();
    if (token === null) return;

    submittingRef.current = true;
    setSending(true);

    try {
      const identifier = values.identifier.trim();
      const result = await requestPasswordReset({
        identifier,
        turnstileToken: token,
      });

      const sentAt = resolveOtpSentAt(PASSWORD_RESET_OTP_PURPOSE, identifier, result);

      navigate(
        resetPasswordHref({
          identifier,
          expiresIn: result.expiresIn,
          resendAfter: result.resendAfter,
          sentAt,
          next: nextPath,
        }),
      );
    } catch (otpError) {
      if (otpError instanceof ApiError) {
        for (const issue of extractValidationIssues(otpError)) {
          if (issue.path === "identifier") {
            requestForm.setError("identifier", { message: issue.message });
          }
        }
      }

      setError(
        getApiErrorMessage(
          otpError,
          "Không thể gửi yêu cầu đặt lại mật khẩu. Vui lòng kiểm tra kết nối và thử lại.",
        ),
      );
    } finally {
      submittingRef.current = false;
      setSending(false);
      resetTurnstile();
    }
  });

  return (
    <AuthShell>
      <div className="animate-auth-rise mx-auto w-full max-w-[480px]">
        <div className="relative rounded-2xl border border-border/70 bg-card/85 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_28px_64px_-32px_rgba(15,23,42,0.32)] backdrop-blur-xl sm:p-8">
          <div className="mb-6">
            <StepIndicator steps={["Xác minh", "Mật khẩu mới"]} current={0} />
          </div>

          <header className="mb-5">
            <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <KeyRound className="size-6" strokeWidth={1.8} aria-hidden />
            </div>
            <h1 className="text-[26px] leading-tight font-extrabold tracking-tight text-foreground">
              Quên mật khẩu
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {isSmsOtpEnabled
                ? "Nhập số điện thoại hoặc email đã đăng ký. Chúng tôi sẽ gửi mã xác thực để đặt lại mật khẩu."
                : "Nhập email đã đăng ký. Chúng tôi sẽ gửi mã xác thực để đặt lại mật khẩu."}
            </p>
          </header>

          <form onSubmit={onRequest} className="space-y-4" noValidate>
            <FormErrorBanner message={error} />

            <TextField
              id="identifier"
              label={isSmsOtpEnabled ? "Số điện thoại hoặc email" : "Email"}
              icon={KeyRound}
              placeholder={isSmsOtpEnabled ? "0912 345 678 hoặc ban@email.com" : "ban@email.com"}
              autoComplete="username"
              error={requestForm.formState.errors.identifier?.message}
              {...requestForm.register("identifier")}
            />

            <TurnstileWidget
              ref={turnstileRef}
              siteKey={TURNSTILE_SITE_KEY}
              onToken={setTurnstileToken}
              onError={() => setError(TURNSTILE_LOAD_ERROR_MESSAGE)}
            />

            <div className="pt-1">
              <SubmitButton loading={sending}>
                {sending ? (
                  "Đang gửi mã…"
                ) : (
                  <>
                    Gửi mã xác thực
                    <ArrowRight className="size-4" aria-hidden />
                  </>
                )}
              </SubmitButton>
            </div>
          </form>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            <Link
              to={loginHref(nextPath)}
              className="inline-flex items-center gap-1.5 font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Quay lại đăng nhập
            </Link>
          </p>
        </div>
      </div>
    </AuthShell>
  );
}
