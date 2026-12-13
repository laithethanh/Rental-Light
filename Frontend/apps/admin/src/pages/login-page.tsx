import { getApiErrorMessage, setAccessToken } from "@repo/api-client";
import { useSession } from "@repo/ui/vite";
import { Building2, Loader2, Lock, ShieldCheck, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { login } from "../lib/auth-api";

export function LoginPage() {
  const session = useSession();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session.status === "authenticated") {
    return <Navigate to="/listings" replace />;
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (identifier.trim() === "" || password === "") {
      setError("Vui lòng nhập đầy đủ tài khoản và mật khẩu.");
      return;
    }

    setLoading(true);

    try {
      const result = await login({ identifier: identifier.trim(), password });
      setAccessToken(result.tokens.accessToken);
      await session.refetch();
      navigate("/listings", { replace: true });
    } catch (loginError) {
      setError(getApiErrorMessage(loginError));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 text-white lg:flex">
        <div className="absolute -top-24 -right-24 size-72 rounded-full bg-sidebar-primary/20 blur-3xl" />
        <div className="absolute -bottom-32 -left-20 size-80 rounded-full bg-sidebar-primary/10 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground">
            <Building2 className="size-6" />
          </span>
          <div>
            <p className="text-lg font-semibold">Trọ Tốt</p>
            <p className="text-sm text-sidebar-foreground">Bảng quản trị nền tảng</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-3xl font-semibold leading-tight">
            Kiểm duyệt tin đăng, gói giá và phí quản lý trong một nơi.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-sidebar-foreground">
            Duyệt tin trước khi công khai, theo dõi gói đăng tin và xác nhận
            thanh toán phí quản lý cho từng nhà trọ.
          </p>
        </div>

        <div className="relative flex items-center gap-2 text-sm text-sidebar-foreground">
          <ShieldCheck className="size-4" />
          Khu vực dành riêng cho quản trị viên nền tảng.
        </div>
      </section>

      <section className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Building2 className="size-5" />
            </span>
            <div>
              <p className="font-semibold text-foreground">Trọ Tốt</p>
              <p className="text-xs text-muted-foreground">Bảng quản trị</p>
            </div>
          </div>

          <h2 className="text-xl font-semibold text-foreground">Đăng nhập</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Sử dụng tài khoản quản trị viên của bạn.
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="identifier"
                className="text-sm font-medium text-foreground"
              >
                Số điện thoại hoặc email
              </label>
              <div className="relative">
                <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="identifier"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  autoComplete="username"
                  className="w-full rounded-lg border border-border bg-card py-2.5 pr-3 pl-9 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/30"
                  placeholder="09xx xxx xxx"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="text-sm font-medium text-foreground"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-border bg-card py-2.5 pr-3 pl-9 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/30"
                  placeholder="••••••••"
                />
              </div>
            </div>

            {error ? (
              <p className="rounded-lg bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? <Loader2 className="size-4 animate-spin" /> : null}
              {loading ? "Đang đăng nhập…" : "Đăng nhập"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
