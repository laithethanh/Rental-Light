import { RefreshCw, TriangleAlert } from "lucide-react";
import {
  Component,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { Button } from "./button";

export interface ErrorBoundaryProps {
  children: ReactNode;
  className?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("[ErrorBoundary] Lỗi hiển thị giao diện", {
      name: error instanceof Error ? error.name : "UnknownError",
      message: error instanceof Error ? error.message : undefined,
      componentStack: info.componentStack,
    });
  }

  private reload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className={cn(
          "flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-5 py-12 text-center shadow-card",
          this.props.className,
        )}
      >
        <span
          aria-hidden
          className="grid size-12 place-items-center rounded-2xl bg-status-yellow-bg text-status-yellow-fg"
        >
          <TriangleAlert className="size-5" strokeWidth={1.8} />
        </span>
        <h2 className="mt-3 text-base font-semibold text-foreground">
          Có lỗi hiển thị
        </h2>
        <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
          Nội dung này không hiển thị được. Vui lòng tải lại trang để tiếp tục.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-5"
          onClick={this.reload}
          leftIcon={<RefreshCw aria-hidden />}
        >
          Tải lại trang
        </Button>
      </div>
    );
  }
}
