"use client";

import { Loader2, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createMaintenanceCommentSchema } from "@/lib/validation";
import { cn } from "@/lib/utils";

const MAX_LENGTH = 2000;

interface MaintenanceCommentFormProps {
  pending: boolean;
  disabled?: boolean;
  onSubmit: (message: string) => Promise<unknown>;
}

export function MaintenanceCommentForm({
  pending,
  disabled = false,
  onSubmit,
}: MaintenanceCommentFormProps) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | undefined>();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = createMaintenanceCommentSchema.safeParse({ message });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Nội dung không hợp lệ.");
      return;
    }

    setError(undefined);

    try {
      await onSubmit(parsed.data.message);
      setMessage("");
    } catch {
      // Giữ nguyên nội dung để người dùng thử lại sau khi xem thông báo lỗi.
    }
  };

  const isDisabled = disabled || pending;

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <label htmlFor="maintenance-comment" className="sr-only">
        Nội dung bình luận
      </label>
      <textarea
        id="maintenance-comment"
        value={message}
        onChange={(event) => {
          setMessage(event.target.value);

          if (error !== undefined) {
            setError(undefined);
          }
        }}
        rows={3}
        maxLength={MAX_LENGTH}
        disabled={isDisabled}
        aria-invalid={error !== undefined}
        placeholder="Nhập bình luận để trao đổi với chủ nhà…"
        className={cn(
          "w-full resize-none rounded-xl border border-border bg-surface-raised px-3.5 py-3 text-sm text-foreground shadow-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60",
          error !== undefined && "border-destructive focus-visible:ring-destructive/30",
        )}
      />

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {error ?? `${message.length}/${MAX_LENGTH}`}
        </p>
        <Button type="submit" size="lg" className="h-9" disabled={isDisabled}>
          {pending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Send className="size-4" aria-hidden />
          )}
          Gửi
        </Button>
      </div>
    </form>
  );
}
