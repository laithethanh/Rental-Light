"use client";

import { Dialog } from "@base-ui/react/dialog";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { getActionErrorMessage } from "@/lib/errors";
import { Alert } from "@/components/feedback/alert";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { deleteMeSchema } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { useDeleteAccount } from "./mutations";

interface DeleteAccountDialogProps {
  onClose: () => void;
}

export function DeleteAccountDialog({ onClose }: DeleteAccountDialogProps) {
  const { logout } = useSession();
  const { toast } = useToast();
  const deleteAccount = useDeleteAccount();
  const [currentPassword, setCurrentPassword] = useState("");
  const [error, setError] = useState<string | undefined>();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = deleteMeSchema.safeParse({ currentPassword });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Mật khẩu không hợp lệ.");
      return;
    }

    setError(undefined);

    try {
      await deleteAccount.mutateAsync(parsed.data.currentPassword);
      toast({
        title: "Tài khoản đã được xoá",
        description: "Chúng tôi rất tiếc khi bạn rời đi.",
        variant: "success",
      });
      onClose();
      await logout();
    } catch (deleteError) {
      setError(
        getActionErrorMessage(deleteError, "Không thể xoá tài khoản", "tài khoản"),
      );
    }
  };

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-dialog bg-surface-overlay backdrop-blur-sm" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-dialog max-h-[92dvh] overflow-y-auto rounded-t-2xl border border-border bg-surface-raised p-5 shadow-pop outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[88dvh] sm:w-[28rem] sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-h3 font-bold text-foreground">
                Xoá tài khoản
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                Hành động này không thể hoàn tác.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Đóng"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>

          <Alert variant="destructive" title="Dữ liệu sẽ bị xoá vĩnh viễn">
            <p>
              Hợp đồng, hóa đơn và thông tin cá nhân của bạn sẽ không còn truy cập
              được sau khi xoá tài khoản.
            </p>
          </Alert>

          <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="delete-account-password"
                className="flex items-center gap-1.5 text-sm font-medium text-foreground"
              >
                <AlertTriangle className="size-4 text-destructive" aria-hidden />
                Nhập mật khẩu để xác nhận
              </label>
              <input
                id="delete-account-password"
                type="password"
                value={currentPassword}
                onChange={(event) => {
                  setCurrentPassword(event.target.value);

                  if (error !== undefined) {
                    setError(undefined);
                  }
                }}
                autoComplete="current-password"
                aria-invalid={error !== undefined}
                className={cn(
                  "h-10 w-full rounded-lg border bg-surface-raised px-3 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2",
                  error !== undefined
                    ? "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/30"
                    : "border-border focus-visible:border-ring focus-visible:ring-ring/40",
                )}
              />
              {error !== undefined && (
                <p role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Dialog.Close render={<Button variant="outline" type="button" />}>
                Hủy
              </Dialog.Close>
              <Button
                type="submit"
                variant="destructive"
                disabled={deleteAccount.isPending}
              >
                {deleteAccount.isPending && (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                )}
                Xoá tài khoản
              </Button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
