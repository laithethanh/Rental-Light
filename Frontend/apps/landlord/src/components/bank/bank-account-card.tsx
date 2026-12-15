import type { BankAccount } from "@repo/types";
import { Button } from "@repo/ui";
import { CreditCard, Pencil, Star, Trash2 } from "lucide-react";
import { cn } from "../../lib/cn";

export interface BankAccountCardProps {
  account: BankAccount;
  canManage: boolean;
  onEdit: (account: BankAccount) => void;
  onSetDefault: (account: BankAccount) => void;
  onDeactivate: (account: BankAccount) => void;
}

const initialsOf = (name: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "NH";
  if (words.length === 1) return words[0]!.slice(0, 3).toUpperCase();
  return words
    .slice(-2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
};

export function BankAccountCard({
  account,
  canManage,
  onEdit,
  onSetDefault,
  onDeactivate,
}: BankAccountCardProps) {
  const inactive = !account.isActive;
  const hasQr = account.qrCodeUrl !== null && account.qrCodeUrl !== undefined;

  return (
    <article
      className={cn(
        "surface-panel flex flex-col overflow-hidden",
        inactive && "opacity-75",
      )}
    >
      <div className="flex items-start gap-3 px-4 pb-3 pt-4">
        <span
          className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-sm font-semibold text-primary"
          aria-hidden
        >
          {initialsOf(account.bankName)}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {account.bankName}
            </h3>
            {account.isDefault ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-status-green-bg px-2 py-0.5 text-[11px] font-medium text-status-green-fg">
                <Star className="size-3 fill-current" strokeWidth={0} aria-hidden />
                Mặc định
              </span>
            ) : null}
            {inactive ? (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                Ngừng dùng
              </span>
            ) : null}
          </div>
          <p className="mt-1 flex items-center gap-1.5 font-mono text-sm tracking-wide text-foreground">
            <CreditCard className="size-3.5 text-muted-foreground" strokeWidth={1.8} aria-hidden />
            {account.accountNumberMasked}
          </p>
          <p className="mt-0.5 truncate text-xs uppercase tracking-wide text-muted-foreground">
            {account.accountHolder}
          </p>
        </div>

        {hasQr ? (
          <img
            src={account.qrCodeUrl ?? undefined}
            alt={`Mã QR ${account.bankName}`}
            className="size-16 shrink-0 rounded-lg border border-border bg-white object-contain p-1"
          />
        ) : (
          <div className="flex size-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-border text-muted-foreground/60">
            <CreditCard className="size-5" strokeWidth={1.6} aria-hidden />
          </div>
        )}
      </div>

      {canManage && !inactive ? (
        <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-border/70 px-3 py-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEdit(account)}
            leftIcon={<Pencil className="size-3.5" strokeWidth={1.9} aria-hidden />}
          >
            Sửa
          </Button>
          {!account.isDefault ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSetDefault(account)}
              leftIcon={<Star className="size-3.5" strokeWidth={1.9} aria-hidden />}
            >
              Đặt mặc định
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto text-destructive hover:bg-destructive/10"
            onClick={() => onDeactivate(account)}
            leftIcon={<Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden />}
          >
            Ngừng dùng
          </Button>
        </div>
      ) : null}
    </article>
  );
}
