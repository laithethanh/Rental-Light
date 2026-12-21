import { FileCheck2, FileText, Loader2 } from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/cn";
import { fileApi } from "../../lib/account-api";
import { getErrorMessage } from "../../lib/errors";
import { toast } from "@repo/ui";

export interface ContractPdfCardProps {
  mediaId: number | null;
  signedAt?: string | null;
  className?: string;
}

export function ContractPdfCard({
  mediaId,
  signedAt,
  className,
}: ContractPdfCardProps) {
  const [busy, setBusy] = useState<"view" | "download" | null>(null);

  const resolve = async (mode: "view" | "download") => {
    if (mediaId === null) return;
    setBusy(mode);
    try {
      const result = await fileApi.getSignedUrl(mediaId);
      if (mode === "view") {
        window.open(result.url, "_blank", "noopener,noreferrer");
      } else {
        const anchor = document.createElement("a");
        anchor.href = result.url;
        anchor.download = `hop-dong-${mediaId}.pdf`;
        anchor.rel = "noopener";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      }
    } catch (error) {
      toast.error(
        getErrorMessage(
          error,
          "Không thể mở tệp hợp đồng. Vui lòng thử lại.",
          "Không thể mở tệp hợp đồng vì quyền truy cập tệp vừa thay đổi ở nơi khác. Vui lòng thử lại.",
        ),
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-xl border border-border bg-card p-3",
        className,
      )}
    >
      <span
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-lg",
          mediaId === null
            ? "bg-muted text-muted-foreground"
            : "bg-status-green-bg text-status-green-fg",
        )}
        aria-hidden
      >
        {mediaId === null ? (
          <FileText className="size-5" strokeWidth={1.8} />
        ) : (
          <FileCheck2 className="size-5" strokeWidth={1.8} />
        )}
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">
          {mediaId === null ? "Chưa có hợp đồng đã ký" : "Hợp đồng đã ký (PDF)"}
        </p>
        <p className="text-xs text-muted-foreground">
          {mediaId === null
            ? "Tải lên bản PDF có chữ ký để kích hoạt hợp đồng."
            : signedAt === null || signedAt === undefined
              ? "Bản đã tải lên"
              : "Đã ký và tải lên"}
        </p>
      </div>

      {mediaId !== null ? (
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => void resolve("view")}
            disabled={busy !== null}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-primary outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {busy === "view" ? (
              <Loader2 className="size-3.5 animate-spin" strokeWidth={2} aria-hidden />
            ) : null}
            Xem
          </button>
          <button
            type="button"
            onClick={() => void resolve("download")}
            disabled={busy !== null}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {busy === "download" ? (
              <Loader2 className="size-3.5 animate-spin" strokeWidth={2} aria-hidden />
            ) : null}
            Tải xuống
          </button>
        </div>
      ) : null}
    </div>
  );
}
