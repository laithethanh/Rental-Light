import { useMemo } from "react";
import { cn } from "../lib/cn";

export interface JsonDiffProps {
  before: unknown;
  after: unknown;
  className?: string;
}

const stringify = (value: unknown): string => {
  if (value === undefined) return "null";

  try {
    return JSON.stringify(value, null, 2) ?? "null";
  } catch {
    return String(value);
  }
};

const isPunctuationOnly = (line: string): boolean =>
  /^[\s{}[\],]*$/.test(line);

interface DiffSideProps {
  label: string;
  lines: string[];
  otherLines: Set<string>;
}

function DiffSide({ label, lines, otherLines }: DiffSideProps) {
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-background">
      <div className="border-b border-border bg-muted/50 px-3 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </div>
      <div className="max-h-96 overflow-auto px-1 py-2 font-mono text-xs leading-5">
        {lines.map((line, index) => {
          const changed =
            !isPunctuationOnly(line) && !otherLines.has(line);

          return (
            <div
              key={index}
              className={cn(
                "flex min-w-max whitespace-pre",
                changed
                  ? "bg-status-yellow-bg/70 text-status-yellow-fg"
                  : "text-foreground",
              )}
            >
              <span
                aria-hidden
                className="w-7 shrink-0 pr-2 text-right text-muted-foreground/50 select-none"
              >
                {index + 1}
              </span>
              <span className="pr-3">{line === "" ? " " : line}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function JsonDiff({ before, after, className }: JsonDiffProps) {
  const diff = useMemo(() => {
    const beforeLines = stringify(before).split("\n");
    const afterLines = stringify(after).split("\n");

    return {
      beforeLines,
      afterLines,
      beforeSet: new Set(beforeLines),
      afterSet: new Set(afterLines),
    };
  }, [before, after]);

  return (
    <div className={cn("grid gap-3 lg:grid-cols-2", className)}>
      <DiffSide
        label="Trước"
        lines={diff.beforeLines}
        otherLines={diff.afterSet}
      />
      <DiffSide
        label="Sau"
        lines={diff.afterLines}
        otherLines={diff.beforeSet}
      />
    </div>
  );
}
