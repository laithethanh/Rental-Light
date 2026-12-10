import { Container } from "@/components/layout/container";

export function DetailSkeleton() {
  return (
    <Container className="py-6 lg:py-10">
      <span className="sr-only">Đang tải thông tin</span>
      <div className="mb-4 h-4 w-52 animate-pulse rounded bg-muted" />
      <div className="h-[280px] animate-pulse rounded-2xl bg-muted sm:h-[360px] lg:h-[440px]" />

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-8">
          <div className="space-y-3">
            <div className="h-8 w-2/3 animate-pulse rounded bg-muted" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
            <div className="flex gap-2 pt-1">
              {[0, 1, 2].map((key) => (
                <div
                  key={key}
                  className="h-8 w-24 animate-pulse rounded-full bg-muted"
                />
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <div className="h-5 w-32 animate-pulse rounded bg-muted" />
            <div className="h-4 w-full animate-pulse rounded bg-muted" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-muted" />
            <div className="h-4 w-4/6 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-40 animate-pulse rounded-xl bg-muted" />
          <div className="h-56 animate-pulse rounded-xl bg-muted" />
        </div>

        <div className="hidden lg:block">
          <div className="h-80 animate-pulse rounded-2xl bg-muted" />
        </div>
      </div>
    </Container>
  );
}
