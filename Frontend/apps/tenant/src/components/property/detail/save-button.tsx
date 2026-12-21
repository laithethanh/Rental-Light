"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { useSession } from "@/hooks/use-session";
import { listingApi } from "@/lib/api-domains";
import { getActionErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

interface SaveButtonProps {
  listingId: number;
  variant?: "icon" | "default";
  className?: string;
}

export function SaveButton({
  listingId,
  variant = "icon",
  className,
}: SaveButtonProps) {
  const { status } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const favoritesQuery = useQuery({
    queryKey: ["listing-favorites"],
    queryFn: () => listingApi.listFavorites(),
    enabled: status === "authenticated",
    staleTime: 60_000,
  });

  const saved =
    favoritesQuery.data?.listings.some((listing) => listing.id === listingId) ??
    false;

  const mutation = useMutation({
    mutationFn: async () => {
      if (saved) {
        await listingApi.unfavorite(listingId);
      } else {
        await listingApi.favorite(listingId);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["listing-favorites"] });
      toast({
        title: saved ? "Đã bỏ lưu tin" : "Đã lưu tin",
        description: saved
          ? undefined
          : "Bạn có thể xem lại trong mục Tin đã lưu.",
        variant: "success",
      });
    },
    onError: (error) => {
      const action = saved ? "Không thể bỏ lưu tin" : "Không thể lưu tin";

      toast({
        title: action,
        description: getActionErrorMessage(error, action, "tin đăng"),
        variant: "error",
      });
    },
  });

  const busy = status === "loading" || mutation.isPending;

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();

    if (busy) {
      return;
    }

    if (status === "guest") {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    mutation.mutate();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      aria-pressed={saved}
      aria-label={saved ? "Bỏ lưu tin" : "Lưu tin"}
      className={cn(
        "inline-flex items-center justify-center gap-2 border border-border bg-surface-raised font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
        variant === "icon"
          ? "size-10 rounded-full"
          : "h-10 rounded-lg px-3 text-sm",
        className,
      )}
    >
      {mutation.isPending ? (
        <Loader2 className="size-4 animate-spin" aria-hidden />
      ) : (
        <Heart
          className={cn("size-4", saved && "fill-destructive text-destructive")}
          aria-hidden
        />
      )}
      {variant === "default" && <span>{saved ? "Đã lưu" : "Lưu tin"}</span>}
    </button>
  );
}
