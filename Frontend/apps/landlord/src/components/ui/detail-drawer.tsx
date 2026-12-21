import { Sheet, type SheetProps } from "@repo/ui";
import type { ReactNode } from "react";
import { LoadingBlock, ErrorBlock } from "./states";

export interface DetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: SheetProps["width"];
  loading?: boolean;
  error?: unknown;
  errorTitle?: string;
  onRetry?: () => void;
  retrying?: boolean;
  bodyClassName?: string;
  className?: string;
}

export function DetailDrawer({
  open,
  onOpenChange,
  title,
  description,
  badge,
  children,
  footer,
  width = "lg",
  loading = false,
  error,
  errorTitle,
  onRetry,
  retrying = false,
  bodyClassName,
  className,
}: DetailDrawerProps) {
  let content: ReactNode;
  if (loading) {
    content = <LoadingBlock label="Đang tải chi tiết..." variant="panel" rows={5} />;
  } else if (error !== undefined && error !== null) {
    content = (
      <ErrorBlock
        error={error}
        title={errorTitle}
        onRetry={onRetry}
        retrying={retrying}
        compact
      />
    );
  } else {
    content = children;
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        <span className="flex flex-wrap items-center gap-2">
          {title}
          {badge}
        </span>
      }
      description={description}
      footer={footer}
      width={width}
      bodyClassName={bodyClassName}
      className={className}
    >
      {content}
    </Sheet>
  );
}
