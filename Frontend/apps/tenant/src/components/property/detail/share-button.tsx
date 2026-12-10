"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { cn } from "@/lib/utils";

interface ShareButtonProps {
  title: string;
  variant?: "icon" | "default";
  className?: string;
}

export function ShareButton({
  title,
  variant = "icon",
  className,
}: ShareButtonProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const url = window.location.href;

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      toast({ title: "Đã sao chép liên kết", variant: "success" });
    } catch {
      toast({
        title: "Không thể chia sẻ",
        description: "Vui lòng sao chép liên kết trên thanh địa chỉ.",
        variant: "error",
      });
    }
  };

  return (
    <button
      type="button"
      onClick={handleShare}
      aria-label="Chia sẻ"
      className={cn(
        "inline-flex items-center justify-center gap-2 border border-border bg-surface-raised font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        variant === "icon"
          ? "size-10 rounded-full"
          : "h-10 rounded-lg px-3 text-sm",
        className,
      )}
    >
      {copied ? (
        <Check className="size-4 text-status-green-fg" aria-hidden />
      ) : (
        <Share2 className="size-4" aria-hidden />
      )}
      {variant === "default" && <span>Chia sẻ</span>}
    </button>
  );
}
