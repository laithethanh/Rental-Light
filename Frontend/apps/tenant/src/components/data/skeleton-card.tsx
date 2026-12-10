import { cn } from "@/lib/utils";

type SkeletonVariant = "property" | "room" | "row" | "search";

export function SkeletonCard({
  variant = "property",
  className,
}: {
  variant?: SkeletonVariant;
  className?: string;
}) {
  if (variant === "search") {
    return (
      <div
        className={cn(
          "animate-pulse overflow-hidden rounded-xl border border-border bg-surface-raised shadow-card md:flex",
          className,
        )}
      >
        <div className="aspect-[16/10] bg-muted md:w-64 md:shrink-0" />
        <div className="flex-1 space-y-3 p-4">
          <div className="h-4 w-3/4 rounded bg-muted" />
          <div className="h-3 w-1/2 rounded bg-muted" />
          <div className="h-3 w-1/3 rounded bg-muted" />
          <div className="h-5 w-2/5 rounded bg-muted" />
        </div>
      </div>
    );
  }

  if (variant === "row") {
    return (
      <div
        className={cn(
          "flex animate-pulse items-center gap-4 rounded-xl border border-border bg-surface-raised p-4",
          className,
        )}
      >
        <div className="size-16 shrink-0 rounded-lg bg-muted" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-1/2 rounded bg-muted" />
          <div className="h-3 w-2/3 rounded bg-muted" />
          <div className="h-3 w-1/3 rounded bg-muted" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "animate-pulse overflow-hidden rounded-xl border border-border bg-surface-raised shadow-card",
        className,
      )}
    >
      <div
        className={cn(
          "bg-muted",
          variant === "property" ? "aspect-[16/10]" : "aspect-[4/3]",
        )}
      />
      <div className="space-y-2.5 p-4">
        <div className="h-4 w-3/4 rounded bg-muted" />
        <div className="h-3 w-1/2 rounded bg-muted" />
        <div className="h-4 w-2/5 rounded bg-muted" />
      </div>
    </div>
  );
}
