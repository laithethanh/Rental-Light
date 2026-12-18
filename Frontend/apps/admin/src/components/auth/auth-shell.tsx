import { BRAND_NAME } from "@repo/ui/brand";
import { useTheme } from "@repo/ui/vite";
import { Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { AdminBrand } from "./admin-brand";
import { AdminBrandPanel } from "./admin-brand-panel";

const LANDLORD_APP_URL = (
  import.meta.env.VITE_LANDLORD_URL ?? "http://localhost:5174"
).replace(/\/+$/, "");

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
      aria-label={
        dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"
      }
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
  return (
    <div className="relative min-h-[100dvh] w-full bg-background lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
      <AdminBrandPanel />

      <div className="auth-bloom relative flex min-h-[100dvh] flex-col">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          aria-hidden
        >
          <div className="absolute -top-32 right-0 size-72 rounded-full bg-primary/[0.07] blur-3xl" />
          <div className="absolute bottom-0 -left-24 size-72 rounded-full bg-sky-400/[0.06] blur-3xl" />
          <div className="absolute top-1/2 left-1/2 size-[32rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-border/40" />
        </div>

        <header className="relative z-10 flex items-center justify-between gap-3 px-5 pt-5 sm:px-8">
          <AdminBrand className="lg:hidden" />
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-border bg-card/60 px-3 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur sm:inline-flex">
              <span
                className="size-1.5 rounded-full bg-emerald-500"
                aria-hidden
              />
              Cổng quản trị
            </span>
            <ThemeToggle />
          </div>
        </header>

        <main className="relative z-10 flex flex-1 items-center justify-center px-5 py-10 sm:px-8 sm:py-12">
          <div className="w-full">{children}</div>
        </main>

        <footer className="relative z-10 px-5 pb-6 sm:px-8">
          <div className="mx-auto flex w-full max-w-[460px] flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              © {CURRENT_YEAR} {BRAND_NAME}
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <a
                href={`${LANDLORD_APP_URL}/login`}
                className="font-medium text-muted-foreground transition-colors hover:text-primary hover:underline"
              >
                Cổng chủ trọ
              </a>
              <span aria-hidden className="text-border">
                ·
              </span>
              <a
                href={`${TENANT_APP_URL}/login`}
                className="font-medium text-muted-foreground transition-colors hover:text-primary hover:underline"
              >
                Cổng người thuê
              </a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
