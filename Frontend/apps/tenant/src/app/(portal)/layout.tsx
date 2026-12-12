import { Suspense, type ReactNode } from "react";
import { Container } from "@/components/layout/container";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import { PortalFooter } from "@/components/layout/portal-footer";
import { PortalHeader } from "@/components/layout/portal-header";
import { PortalTabNav } from "@/components/layout/portal-tab-nav";
import { PortalSkeleton, SessionGate } from "@/components/layout/session-gate";

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PortalSkeleton />}>
      <SessionGate>
        <div className="flex min-h-dvh flex-col bg-background">
          <a
            href="#main"
            className="sr-only rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-toast"
          >
            Bỏ qua điều hướng
          </a>
          <PortalHeader />
          <PortalTabNav />
          <main id="main" className="flex-1">
            <Container className="py-6 lg:py-8">{children}</Container>
          </main>
          <PortalFooter />
          <MobileTabBar />
        </div>
      </SessionGate>
    </Suspense>
  );
}
