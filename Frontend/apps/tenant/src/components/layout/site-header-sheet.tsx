"use client";

import { Dialog } from "@base-ui/react/dialog";
import { LogIn, UserPlus, UserRound, X } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { useSession } from "@/hooks/use-session";
import { loginHref, registerHref } from "@/lib/auth-redirect";
import { cn } from "@/lib/utils";

export interface NavItem {
  label: string;
  href: string;
}

interface SiteHeaderSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: NavItem[];
  pathname: string;
}

export function SiteHeaderSheet({
  open,
  onOpenChange,
  items,
  pathname,
}: SiteHeaderSheetProps) {
  const { status } = useSession();

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-sheet bg-surface-overlay backdrop-blur-sm data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
        <Dialog.Popup className="fixed inset-y-0 right-0 z-sheet flex w-full max-w-xs flex-col border-l border-border bg-surface-raised p-4 shadow-pop outline-none data-[starting-style]:translate-x-full data-[ending-style]:translate-x-full data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 transition-[transform,opacity] duration-300 ease-out-expo">
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-h3 font-bold">Menu</Dialog.Title>
            <Dialog.Close
              aria-label="Đóng menu"
              className="inline-flex size-9 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>

          <nav aria-label="Chính" className="mt-6 flex flex-col gap-1">
            {items.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => onOpenChange(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-secondary text-secondary-foreground"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto flex flex-col gap-2 border-t border-border pt-4">
            <div className="flex items-center justify-between rounded-lg px-3 py-2">
              <span className="text-sm text-muted-foreground">Giao diện</span>
              <ThemeToggle />
            </div>
            {status === "authenticated" ? (
              <Button
                variant="default"
                nativeButton={false}
                onClick={() => onOpenChange(false)}
                render={<Link href="/tai-khoan" />}
                className="w-full"
              >
                <UserRound className="size-4" aria-hidden />
                Vào tài khoản
              </Button>
            ) : (
              <>
                <Button
                  variant="default"
                  nativeButton={false}
                  onClick={() => onOpenChange(false)}
                  render={<Link href={loginHref(pathname)} />}
                  className="w-full"
                >
                  <LogIn className="size-4" aria-hidden />
                  Đăng nhập
                </Button>
                <Button
                  variant="outline"
                  nativeButton={false}
                  onClick={() => onOpenChange(false)}
                  render={<Link href={registerHref(pathname)} />}
                  className="w-full"
                >
                  <UserPlus className="size-4" aria-hidden />
                  Đăng ký
                </Button>
              </>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
