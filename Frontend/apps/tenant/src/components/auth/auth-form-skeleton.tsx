export function AuthFormSkeleton() {
  return (
    <div
      role="status"
      aria-label="Đang tải biểu mẫu"
      className="animate-pulse space-y-6"
    >
      <div className="space-y-2.5">
        <div className="h-7 w-3/5 rounded-md bg-muted" />
        <div className="h-4 w-4/5 rounded bg-muted/70" />
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <div className="h-3.5 w-24 rounded bg-muted/70" />
          <div className="h-11 w-full rounded-xl bg-muted/60" />
        </div>
        <div className="space-y-2">
          <div className="h-3.5 w-20 rounded bg-muted/70" />
          <div className="h-11 w-full rounded-xl bg-muted/60" />
        </div>
        <div className="h-11 w-full rounded-xl bg-muted/60" />
        <div className="h-12 w-full rounded-xl bg-primary/20" />
      </div>

      <div className="h-4 w-2/3 rounded bg-muted/60" />
      <span className="sr-only">Đang tải…</span>
    </div>
  );
}
