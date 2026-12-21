"use client";

import { FileDown, Image as ImageIcon, Loader2 } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { getActionErrorMessage, toApiError } from "@/lib/errors";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { fileApi } from "@/lib/api-domains";

interface SignedFileButtonProps {
  mediaId: number;
  label: string;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
  kind?: "file" | "image";
  notFoundMessage?: string;
}

export function SignedFileButton({
  mediaId,
  label,
  variant = "outline",
  size = "default",
  className,
  kind = "file",
  notFoundMessage,
}: SignedFileButtonProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const open = async () => {
    setLoading(true);

    try {
      const file = await fileApi.getSignedUrl(mediaId);
      window.open(file.url, "_blank", "noopener,noreferrer");
    } catch (error) {
      const apiError = toApiError(error);
      const description =
        apiError.status === 404
          ? (notFoundMessage ??
            "Tệp chưa được tải lên hoặc không còn tồn tại. Vui lòng liên hệ chủ trọ.")
          : getActionErrorMessage(error, "Không thể mở tệp", "tệp");

      toast({
        title: apiError.status === 404 ? "Chưa có tệp" : "Không tải được tệp",
        description,
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const Icon = kind === "image" ? ImageIcon : FileDown;

  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      onClick={() => {
        void open();
      }}
      disabled={loading}
    >
      {loading ? (
        <Loader2 className="size-4 animate-spin" aria-hidden />
      ) : (
        <Icon className="size-4" aria-hidden />
      )}
      {label}
    </Button>
  );
}
