import { useEffect, useState } from "react";
import { useSession } from "./session-provider";

interface LogoutConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LogoutConfirmDialog({
  open,
  onOpenChange,
}: LogoutConfirmDialogProps) {
  const { logout } = useSession();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };

    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onOpenChange]);

  if (!open) return null;

  const handleConfirm = async () => {
    setLoading(true);

    try {
      await logout();
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="presentation"
        className="absolute inset-0"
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
        <h2
          id="logout-confirm-title"
          className="text-base font-semibold text-foreground"
        >
          Đăng xuất
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Bạn có chắc muốn đăng xuất khỏi tài khoản?
        </p>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={loading}
            className="rounded-lg border border-border px-3.5 py-2 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-60"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-destructive px-3.5 py-2 text-sm font-medium text-destructive-foreground transition hover:opacity-90 disabled:opacity-60"
          >
            {loading && (
              <span
                aria-hidden
                className="size-4 animate-spin rounded-full border-2 border-destructive-foreground/40 border-t-destructive-foreground"
              />
            )}
            Đăng xuất
          </button>
        </div>
      </div>
    </div>
  );
}
