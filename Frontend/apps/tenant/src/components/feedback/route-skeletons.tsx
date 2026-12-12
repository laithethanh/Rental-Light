import { SkeletonCard } from "@/components/data/skeleton-card";
import { Container } from "@/components/layout/container";

const MARKETING_CARD_KEYS = [0, 1, 2, 3, 4, 5];
const PORTAL_CARD_KEYS = [0, 1, 2];

export function MarketingRouteSkeleton() {
  return (
    <Container className="py-6 lg:py-10">
      <span className="sr-only">Đang tải nội dung</span>
      <div className="mb-4 h-4 w-40 animate-pulse rounded bg-muted" />
      <div className="space-y-3">
        <div className="h-8 w-64 max-w-full animate-pulse rounded bg-muted" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {MARKETING_CARD_KEYS.map((key) => (
          <SkeletonCard key={key} variant="property" />
        ))}
      </div>
    </Container>
  );
}

export function PortalRouteSkeleton() {
  return (
    <div
      role="status"
      aria-label="Đang tải nội dung"
      className="space-y-6 lg:space-y-8"
    >
      <div className="space-y-2">
        <div className="h-8 w-56 max-w-full animate-pulse rounded bg-muted" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PORTAL_CARD_KEYS.map((key) => (
          <div
            key={key}
            className="h-36 animate-pulse rounded-xl border border-border bg-surface-raised"
          />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {PORTAL_CARD_KEYS.slice(0, 2).map((key) => (
          <div
            key={key}
            className="h-48 animate-pulse rounded-xl border border-border bg-surface-raised"
          />
        ))}
      </div>
      <span className="sr-only">Đang tải…</span>
    </div>
  );
}
