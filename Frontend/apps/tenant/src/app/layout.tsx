import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { QueryProvider } from "@/components/providers/query-provider";
import { NavigationProgress } from "@/components/providers/navigation-progress";
import { TenantPublicSettingsProvider } from "@/components/providers/public-settings-provider";
import { SessionProvider } from "@/components/providers/session-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import { ThemeProvider } from "@/components/theme-provider";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Rental Light — Thuê nhà nhẹ nhàng",
  description: "Nền tảng thuê nhà dành cho người thuê: tìm phòng, hợp đồng và thanh toán minh bạch.",
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    nosnippet: true,
    noimageindex: true,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${beVietnamPro.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <NavigationProgress />
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <QueryProvider>
            <TenantPublicSettingsProvider>
              <ToastProvider>
                <SessionProvider>{children}</SessionProvider>
              </ToastProvider>
            </TenantPublicSettingsProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
