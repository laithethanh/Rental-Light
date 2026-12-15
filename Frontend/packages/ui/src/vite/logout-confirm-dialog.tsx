import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useSession } from "./session-provider";

interface LogoutConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function LogoutIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" x2="9" y1="12" y2="12" />
    </svg>
  );
}

function Spinner({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeOpacity="0.25"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function LogoutConfirmDialog({
  open,
  onOpenChange,
}: LogoutConfirmDialogProps) {
  const { logout } = useSession();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setLoading(false);
      return;
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) {
        onOpenChange(false);
      }
    };

    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, loading, onOpenChange]);

  if (!open) return null;

  const handleConfirm = async () => {
    if (loading) return;

    setLoading(true);

    try {
      await logout();
    } finally {
      setLoading(false);
      onOpenChange(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        role="presentation"
        className="absolute inset-0 bg-black/50"
        aria-hidden="true"
        onClick={() => {
          if (!loading) onOpenChange(false);
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="logout-confirm-title"
        className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-pop"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-destructive/10 text-destructive">
            <LogoutIcon className="size-5" />
          </span>
          <div className="min-w-0">
            <h2
              id="logout-confirm-title"
              className="text-base font-semibold text-foreground"
            >
              Đăng xuất
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Bạn có chắc muốn đăng xuất khỏi tài khoản? Bạn sẽ cần đăng nhập lại
              để tiếp tục sử dụng.
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={loading}
            className="rounded-lg border border-border px-3.5 py-2 text-sm font-medium text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-destructive px-3.5 py-2 text-sm font-medium text-destructive-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <Spinner className="size-4 animate-spin" />
                Đang đăng xuất…
              </>
            ) : (
              <>
                <LogoutIcon className="size-4" />
                Đăng xuất
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
