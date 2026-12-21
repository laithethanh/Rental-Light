"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiError, extractValidationIssues } from "@repo/api-client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers/toast-provider";
import { changePassword } from "@/lib/auth-api";
import { getActionErrorMessage } from "@/lib/errors";
import {
  changePasswordSchema,
  passwordScore,
  passwordScoreMeta,
} from "@/lib/validation";
import { cn } from "@/lib/utils";
import { accountQueryKeys } from "./queries";

interface ChangePasswordDialogProps {
  onClose: () => void;
}

type FieldName = "currentPassword" | "newPassword" | "confirmNewPassword";
type FieldErrors = Partial<Record<FieldName, string>>;

const FIELD_NAMES: readonly FieldName[] = [
  "currentPassword",
  "newPassword",
  "confirmNewPassword",
];

const isFieldName = (value: string): value is FieldName =>
  (FIELD_NAMES as readonly string[]).includes(value);

const ERROR_CODE_FIELD: Record<string, FieldName> = {
  PASSWORD_INCORRECT: "currentPassword",
  PASSWORD_UNCHANGED: "newPassword",
};

const fieldBase =
  "h-10 w-full rounded-lg border bg-surface-raised px-3 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60";

const fieldNormal =
  "border-border focus-visible:border-ring focus-visible:ring-ring/40";

const fieldError =
  "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/30";

export function ChangePasswordDialog({ onClose }: ChangePasswordDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  const score = passwordScore(newPassword);
  const scoreMeta = passwordScoreMeta[score];

  const clearFieldError = (field: FieldName) => {
    setErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }

      const next = { ...current };
      delete next[field];

      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmNewPassword,
    });

    if (!parsed.success) {
      const fieldErrors: FieldErrors = {};

      for (const issue of parsed.error.issues) {
        const field = issue.path[0];

        if (typeof field === "string" && isFieldName(field) && fieldErrors[field] === undefined) {
          fieldErrors[field] = issue.message;
        }
      }

      setErrors(fieldErrors);
      setFormError(undefined);
      return;
    }

    setErrors({});
    setFormError(undefined);
    setSubmitting(true);

    try {
      const result = await changePassword(parsed.data);

      void queryClient.invalidateQueries({ queryKey: accountQueryKeys.sessions });

      toast({
        title: "Đổi mật khẩu thành công",
        description:
          result.revokedSessions > 0
            ? "Các thiết bị khác đã được đăng xuất để bảo mật tài khoản."
            : "Lần đăng nhập tiếp theo hãy dùng mật khẩu mới.",
        variant: "success",
      });

      onClose();
    } catch (error) {
      if (error instanceof ApiError) {
        const mappedField = ERROR_CODE_FIELD[error.code ?? ""];

        if (mappedField !== undefined) {
          const next: FieldErrors = {};
          next[mappedField] = error.message;
          setErrors(next);
          return;
        }

        let matched = false;
        const fieldErrors: FieldErrors = {};

        for (const issue of extractValidationIssues(error)) {
          if (isFieldName(issue.path)) {
            fieldErrors[issue.path] = issue.message;
            matched = true;
          }
        }

        if (matched) {
          setErrors(fieldErrors);
          return;
        }
      }

      setFormError(
        getActionErrorMessage(
          error,
          "Không thể đổi mật khẩu",
          "phiên đăng nhập hoặc mật khẩu",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !submitting) {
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
                Đổi mật khẩu
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                Nhập mật khẩu hiện tại để xác nhận, sau đó đặt mật khẩu mới.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Đóng"
              disabled={submitting}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="change-current-password"
                className="flex items-center gap-1.5 text-sm font-medium text-foreground"
              >
                <KeyRound className="size-4" aria-hidden />
                Mật khẩu hiện tại
              </label>
              <input
                id="change-current-password"
                type="password"
                value={currentPassword}
                onChange={(event) => {
                  setCurrentPassword(event.target.value);
                  clearFieldError("currentPassword");
                }}
                autoComplete="current-password"
                aria-invalid={errors.currentPassword !== undefined}
                aria-describedby={
                  errors.currentPassword !== undefined
                    ? "change-current-password-error"
                    : undefined
                }
                disabled={submitting}
                className={cn(
                  fieldBase,
                  errors.currentPassword !== undefined ? fieldError : fieldNormal,
                )}
              />
              {errors.currentPassword !== undefined && (
                <p
                  id="change-current-password-error"
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {errors.currentPassword}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="change-new-password"
                className="text-sm font-medium text-foreground"
              >
                Mật khẩu mới
              </label>
              <input
                id="change-new-password"
                type="password"
                value={newPassword}
                onChange={(event) => {
                  setNewPassword(event.target.value);
                  clearFieldError("newPassword");
                }}
                autoComplete="new-password"
                aria-invalid={errors.newPassword !== undefined}
                aria-describedby={
                  errors.newPassword !== undefined
                    ? "change-new-password-error"
                    : undefined
                }
                disabled={submitting}
                className={cn(
                  fieldBase,
                  errors.newPassword !== undefined ? fieldError : fieldNormal,
                )}
              />
              {errors.newPassword !== undefined ? (
                <p
                  id="change-new-password-error"
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {errors.newPassword}
                </p>
              ) : (
                newPassword.length > 0 && (
                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex gap-1">
                      {[0, 1, 2, 3].map((segment) => (
                        <span
                          key={segment}
                          className={cn(
                            "h-1 flex-1 rounded-full transition-colors duration-300",
                            segment < score ? scoreMeta.color : "bg-muted",
                          )}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Độ mạnh:{" "}
                      <span className="font-semibold text-foreground">
                        {scoreMeta.label}
                      </span>
                    </p>
                  </div>
                )
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="change-confirm-password"
                className="text-sm font-medium text-foreground"
              >
                Xác nhận mật khẩu mới
              </label>
              <input
                id="change-confirm-password"
                type="password"
                value={confirmNewPassword}
                onChange={(event) => {
                  setConfirmNewPassword(event.target.value);
                  clearFieldError("confirmNewPassword");
                }}
                autoComplete="new-password"
                aria-invalid={errors.confirmNewPassword !== undefined}
                aria-describedby={
                  errors.confirmNewPassword !== undefined
                    ? "change-confirm-password-error"
                    : undefined
                }
                disabled={submitting}
                className={cn(
                  fieldBase,
                  errors.confirmNewPassword !== undefined ? fieldError : fieldNormal,
                )}
              />
              {errors.confirmNewPassword !== undefined && (
                <p
                  id="change-confirm-password-error"
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {errors.confirmNewPassword}
                </p>
              )}
            </div>

            {formError !== undefined && (
              <p role="alert" className="text-xs text-destructive">
                {formError}
              </p>
            )}

            <p className="text-xs text-muted-foreground">
              Khi đổi mật khẩu, các phiên đăng nhập khác sẽ bị đăng xuất để bảo
              mật tài khoản.
            </p>

            <div className="flex justify-end gap-2 pt-1">
              <Dialog.Close render={<Button variant="outline" type="button" disabled={submitting} />}>
                Hủy
              </Dialog.Close>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Đổi mật khẩu
              </Button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
