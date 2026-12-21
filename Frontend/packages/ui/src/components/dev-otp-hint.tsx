import { FlaskConical } from "lucide-react";
import { cn } from "../lib/cn";

export interface DevOtpHintProps {
  code: string;
  className?: string;
}

/**
 * Hiển thị mã OTP dạng rõ ở môi trường dev khi backend gửi SMS qua provider
 * `console` (không có SMS thật). Không bao giờ xuất hiện ở production.
 */
export function DevOtpHint({ code, className }: DevOtpHintProps) {
  return (
    <div
      role="note"
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-xl border border-dashed border-amber-500/50 bg-amber-500/10 px-3 py-2 text-center text-xs text-amber-700 dark:text-amber-300",
        className,
      )}
    >
      <span className="inline-flex items-center gap-1.5 font-medium">
        <FlaskConical className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
        Dev · SMS console
      </span>
      <span>Mã OTP:</span>
      <code className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-sm font-bold tracking-[0.3em] text-amber-800 dark:text-amber-200">
        {code}
      </code>
    </div>
  );
}
