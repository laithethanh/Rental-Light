import { cn } from "@repo/ui";
import { ArrowUpRight } from "lucide-react";
import type {
  KeyboardEvent,
  MouseEvent,
  ReactNode,
} from "react";
import { Link } from "react-router-dom";

export interface EntityLinkProps {
  to: string;
  enabled: boolean;
  children: ReactNode;
  ariaLabel?: string;
  className?: string;
  stopRowActivation?: boolean;
  onNavigate?: () => void;
}

const stopRowActivation = (event: MouseEvent<HTMLElement>) => {
  event.stopPropagation();
};

const stopRowActivationOnKey = (event: KeyboardEvent<HTMLElement>) => {
  if (event.key === "Enter" || event.key === " ") {
    event.stopPropagation();
  }
};

export function EntityLink({
  to,
  enabled,
  children,
  ariaLabel,
  className,
  stopRowActivation: shouldStopRowActivation = false,
  onNavigate,
}: EntityLinkProps) {
  if (!enabled) {
    return (
      <span
        className={cn(
          "inline-flex items-center font-mono text-xs text-muted-foreground",
          className,
        )}
      >
        {children}
      </span>
    );
  }

  return (
    <Link
      to={to}
      aria-label={ariaLabel}
      onClick={(event) => {
        if (shouldStopRowActivation) stopRowActivation(event);
        onNavigate?.();
      }}
      onKeyDown={
        shouldStopRowActivation ? stopRowActivationOnKey : undefined
      }
      className={cn(
        "inline-flex items-center gap-0.5 rounded-sm font-mono text-xs font-medium text-foreground transition-colors hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      {children}
      <ArrowUpRight className="size-3 shrink-0" strokeWidth={2} aria-hidden />
    </Link>
  );
}
