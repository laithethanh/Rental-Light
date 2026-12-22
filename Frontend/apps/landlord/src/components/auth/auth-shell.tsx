import { Moon, Sun } from "lucide-react";
import { usePublicSettings } from "@repo/ui/public-settings";
import { useTheme } from "@repo/ui/vite";
import type { ReactNode } from "react";
import { AuthBrand } from "./brand";
import { LandlordBrandPanel } from "./brand-panel";

const TENANT_APP_URL = (
  import.meta.env.VITE_TENANT_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

const CURRENT_YEAR = new Date().getFullYear();

function ThemeToggle() {
  const { dark, toggle } = useTheme();

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
      className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card/70 text-muted-foreground shadow-sm backdrop-blur transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {dark ? (
        <Sun className="size-4" strokeWidth={1.9} aria-hidden />
      ) : (
        <Moon className="size-4" strokeWidth={1.9} aria-hidden />
      )}
    </button>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  const { settings } = usePublicSettings();

  return (
    <div className="relative min-h-[100dvh] w-full bg-background lg:grid lg:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)]">
      <LandlordBrandPanel />

      <div className="auth-bloom relative flex min-h-[100dvh] flex-col">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          <div className="absolute -top-32 right-0 size-72 rounded-full bg-primary/[0.07] blur-3xl" />
          <div className="absolute bottom-0 -left-24 size-72 rounded-full bg-sky-400/[0.06] blur-3xl" />
        </div>

        <header className="relative flex items-center justify-between gap-3 px-5 pt-5 sm:px-8">
          <AuthBrand className="lg:hidden" />
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-border bg-card/60 px-3 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur sm:inline-flex">
              <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
              Kết nối bảo mật
            </span>
            <ThemeToggle />
          </div>
        </header>

        <main className="relative flex flex-1 items-center justify-center px-5 py-10 sm:px-8 sm:py-12">
          <div className="w-full">{children}</div>
        </main>

        <footer className="relative px-5 pb-6 sm:px-8">
          <div className="mx-auto flex w-full max-w-[460px] flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>© {CURRENT_YEAR} {settings.appName}</span>
            <a
              href={`${TENANT_APP_URL}/login`}
              className="font-medium text-primary transition-colors hover:text-primary-hover hover:underline"
            >
              Bạn là người thuê? Đăng nhập tại đây
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}
