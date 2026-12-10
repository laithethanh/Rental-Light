import { cn } from "@/lib/utils";

export interface TimelineItem {
  title: string;
  description?: string;
  time?: string;
  state?: "done" | "current" | "pending";
}

const DOT_CLASS = {
  done: "border-primary bg-primary",
  current: "border-primary bg-background ring-4 ring-primary/15",
  pending: "border-border bg-background",
} as const;

const TEXT_CLASS = {
  done: "text-foreground",
  current: "text-foreground font-semibold",
  pending: "text-muted-foreground",
} as const;

export function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <ol className="relative flex flex-col gap-5">
      {items.map((item, index) => {
        const state = item.state ?? "pending";
        const isLast = index === items.length - 1;

        return (
          <li key={`${item.title}-${index}`} className="relative flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "mt-1 size-3 shrink-0 rounded-full border-2",
                  DOT_CLASS[state],
                )}
                aria-hidden
              />
              {!isLast && <span className="mt-1 w-px flex-1 bg-border" aria-hidden />}
            </div>
            <div className="min-w-0 pb-1">
              <p className={cn("text-sm", TEXT_CLASS[state])}>{item.title}</p>
              {item.description !== undefined && (
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {item.description}
                </p>
              )}
              {item.time !== undefined && (
                <p className="mt-1 text-xs text-muted-foreground">{item.time}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
