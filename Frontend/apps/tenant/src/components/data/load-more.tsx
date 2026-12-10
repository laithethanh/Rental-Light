"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface LoadMoreProps {
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
  label?: string;
  endLabel?: string;
  className?: string;
}

export function LoadMore({
  hasMore,
  loading,
  onLoadMore,
  label = "Tải thêm",
  endLabel = "Bạn đã xem hết.",
  className,
}: LoadMoreProps) {
  if (!hasMore) {
    return (
      <p className={cn("text-center text-sm text-muted-foreground", className)}>
        {endLabel}
      </p>
    );
  }

  return (
    <div className={cn("flex justify-center", className)}>
      <Button variant="outline" size="lg" onClick={onLoadMore} disabled={loading}>
        {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {label}
      </Button>
    </div>
  );
}
