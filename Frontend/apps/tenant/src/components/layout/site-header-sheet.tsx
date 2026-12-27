"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronDown, LogIn, LogOut, UserPlus, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { useSession } from "@/hooks/use-session";
import { loginHref, registerHref } from "@/lib/auth-redirect";
import { getCategoryIcon } from "@/lib/listing-category-icons";
import { LISTING_CATEGORY_META } from "@/lib/listing-categories";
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
  const { status, logout } = useSession();
  const [findRoomOpen, setFindRoomOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setFindRoomOpen(false);
    }
    onOpenChange(nextOpen);
  };

  return (
    <>
      <Dialog.Root open={open} onOpenChange={handleOpenChange}>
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

              if (item.href === "/tin-dang") {
                return (
                  <div key={item.href}>
                    <div className="flex items-center gap-1">
                      <Link
                        href={item.href}
                        onClick={() => handleOpenChange(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex-1 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                          active
                            ? "bg-secondary text-secondary-foreground"
                            : "text-foreground hover:bg-muted",
                        )}
                      >
                        {item.label}
                      </Link>
                      <button
                        type="button"
                        aria-label={
                          findRoomOpen
                            ? "Thu gọn danh mục tìm phòng"
                            : "Mở danh mục tìm phòng"
                        }
                        aria-expanded={findRoomOpen}
                        aria-controls="site-header-sheet-find-room"
                        onClick={() => setFindRoomOpen((value) => !value)}
                        className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ChevronDown
                          className={cn(
                            "size-4 transition-transform duration-200",
                            findRoomOpen && "rotate-180",
                          )}
                          aria-hidden
                        />
                      </button>
                    </div>

                    {findRoomOpen && (
                      <ul
                        id="site-header-sheet-find-room"
                        className="mt-1 ml-3 flex flex-col gap-0.5 border-l border-border pl-2"
                      >
                        {LISTING_CATEGORY_META.map((category) => {
                          const Icon = getCategoryIcon(category.value);

                          return (
                            <li key={category.value}>
                              <Link
                                href={`${item.href}?category=${category.value}`}
                                onClick={() => handleOpenChange(false)}
                                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                              >
                                <Icon className="size-4" aria-hidden />
                                {category.label}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => handleOpenChange(false)}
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
              <>
                <Button
                  variant="default"
                  nativeButton={false}
                  onClick={() => handleOpenChange(false)}
                  render={<Link href="/tai-khoan" />}
                  className="w-full"
                >
                  <UserRound className="size-4" aria-hidden />
                  Vào tài khoản
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setConfirmLogout(true)}
                  className="w-full"
                >
                  <LogOut className="size-4" aria-hidden />
                  Đăng xuất
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="default"
                  nativeButton={false}
                  onClick={() => handleOpenChange(false)}
                  render={<Link href={loginHref(pathname)} />}
                  className="w-full"
                >
                  <LogIn className="size-4" aria-hidden />
                  Đăng nhập
                </Button>
                <Button
                  variant="outline"
                  nativeButton={false}
                  onClick={() => handleOpenChange(false)}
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
      <ConfirmDialog
        open={confirmLogout}
        onOpenChange={setConfirmLogout}
        title="Đăng xuất"
        description="Bạn có chắc muốn đăng xuất khỏi tài khoản?"
        confirmLabel="Đăng xuất"
        cancelLabel="Huỷ"
        destructive
        onConfirm={() => {
          setConfirmLogout(false);
          handleOpenChange(false);
          void logout();
        }}
      />
    </>
  );
}
