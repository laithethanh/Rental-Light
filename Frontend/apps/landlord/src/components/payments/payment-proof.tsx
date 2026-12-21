import type { Payment } from "@repo/types";
import { ImageOff, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/cn";
import { getErrorMessage } from "../../lib/errors";
import { useSignedFileUrl } from "../../hooks/use-signed-file";
import { ImageViewer } from "../ui/image-viewer";

export interface PaymentProofProps {
  payment: Payment;
  className?: string;
  thumbClassName?: string;
  compact?: boolean;
}

export function PaymentProof({
  payment,
  className,
  thumbClassName,
  compact = false,
}: PaymentProofProps) {
  const directUrl =
    payment.proofImageUrl !== null && payment.proofImageUrl.trim() !== ""
      ? payment.proofImageUrl
      : null;
  const mediaId = payment.proofImageMediaId;
  const signedQuery = useSignedFileUrl(
    directUrl !== null ? null : mediaId,
  );
  const url = directUrl ?? signedQuery.data?.url ?? null;
  const [viewerOpen, setViewerOpen] = useState(false);

  if (mediaId === null && directUrl === null) {
    return (
      <div
        className={cn(
          "flex items-center gap-2 rounded-xl border border-dashed border-border px-3 py-3 text-xs text-muted-foreground",
          className,
        )}
      >
        <ImageOff className="size-4 shrink-0" strokeWidth={1.8} aria-hidden />
        Không có chứng từ đính kèm
      </div>
    );
  }

  if (signedQuery.isLoading && url === null) {
    return (
      <div
        className={cn(
          "flex items-center gap-2 rounded-xl border border-border px-3 py-3 text-xs text-muted-foreground",
          className,
        )}
      >
        <Loader2 className="size-4 shrink-0 animate-spin" strokeWidth={1.9} aria-hidden />
        Đang tải chứng từ...
      </div>
    );
  }

  if (url === null) {
    return (
      <div
        className={cn(
          "flex items-center justify-between gap-2 rounded-xl border border-dashed border-border px-3 py-3 text-xs text-muted-foreground",
          className,
        )}
      >
        <span
          className="flex min-w-0 items-center gap-2"
          title={getErrorMessage(
            signedQuery.error,
            "Không tải được chứng từ. Vui lòng thử lại.",
          )}
        >
          <ImageOff className="size-4 shrink-0" strokeWidth={1.8} aria-hidden />
          Không tải được chứng từ
        </span>
        {directUrl === null ? (
          <button
            type="button"
            onClick={() => void signedQuery.refetch()}
            disabled={signedQuery.isFetching}
            className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline disabled:opacity-60"
          >
            {signedQuery.isFetching ? (
              <Loader2 className="size-3.5 animate-spin" strokeWidth={1.9} aria-hidden />
            ) : (
              <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
            )}
            Thử lại
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setViewerOpen(true)}
        className={cn(
          "group relative block overflow-hidden rounded-xl border border-border bg-muted/30 outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          thumbClassName,
        )}
        aria-label="Xem chứng từ thanh toán"
      >
        <img
          src={url}
          alt={`Chứng từ ${payment.paymentCode}`}
          className={cn(
            "object-cover transition-transform group-hover:scale-[1.02]",
            compact ? "size-12" : "h-40 w-full object-contain",
          )}
          loading="lazy"
        />
      </button>

      <ImageViewer
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        images={[{ url, alt: `Chứng từ ${payment.paymentCode}` }]}
      />
    </div>
  );
}
