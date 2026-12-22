import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandPanel } from "@/components/auth/brand-panel";
import { BrandLogo } from "@/components/auth/brand-logo";
import { AppName } from "@/components/layout/app-name";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-[100dvh] w-full bg-surface">
      <BrandPanel />

      <main className="relative flex flex-1 flex-col overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute -right-[12%] -top-28 size-[440px] rounded-full bg-primary/10 blur-3xl dark:bg-primary/15" />
          <div className="absolute -bottom-[18%] -left-[12%] size-[380px] rounded-full bg-secondary blur-3xl dark:bg-secondary/50" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(37,99,235,0.06),transparent_55%)] dark:bg-[radial-gradient(circle_at_70%_20%,rgba(96,165,250,0.10),transparent_55%)]" />
        </div>

        <header className="relative z-20 flex items-center justify-between px-5 py-4 sm:px-8 lg:hidden">
          <BrandLogo compact />
          <ThemeToggle />
        </header>

        <div className="absolute right-5 top-5 z-20 hidden lg:block xl:right-8 xl:top-8">
          <ThemeToggle />
        </div>

        <div className="relative z-10 flex flex-1 items-center justify-center px-5 py-8 sm:px-8 sm:py-12">
          <div className="w-full max-w-[430px]">
            <Link
              href="/"
              className="mb-6 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Về trang chủ
            </Link>
            {children}
          </div>
        </div>

        <footer className="relative z-10 px-6 pb-6 text-center text-xs text-muted-foreground">
          <AppName className="font-medium text-foreground/80" />
          <span aria-hidden className="mx-2 text-border">·</span>
          <Link
            href="/dieu-khoan"
            className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Điều khoản sử dụng
          </Link>
          <span aria-hidden className="mx-2 text-border">·</span>
          <Link
            href="/chinh-sach-bao-mat"
            className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Chính sách bảo mật
          </Link>
        </footer>
      </main>
    </div>
  );
}
