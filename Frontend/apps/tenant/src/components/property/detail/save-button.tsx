"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useToast } from "@/components/providers/toast-provider";
import { useSession } from "@/hooks/use-session";
import { favoriteApi } from "@/lib/api-domains";
import { cn } from "@/lib/utils";

interface SaveButtonProps {
  roomId: number;
  variant?: "icon" | "default";
  className?: string;
}

export function SaveButton({
  roomId,
  variant = "icon",
  className,
}: SaveButtonProps) {
  const { status } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const favoritesQuery = useQuery({
    queryKey: ["favorites"],
    queryFn: () => favoriteApi.list(),
    enabled: status === "authenticated",
    staleTime: 60_000,
  });

  const saved =
    favoritesQuery.data?.rooms.some((room) => room.id === roomId) ?? false;

  const mutation = useMutation({
    mutationFn: async () => {
      if (saved) {
        await favoriteApi.remove(roomId);
      } else {
        await favoriteApi.add(roomId);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["favorites"] });
      toast({
        title: saved ? "Đã bỏ lưu phòng" : "Đã lưu phòng",
        description: saved
          ? undefined
          : "Bạn có thể xem lại trong mục Phòng đã lưu.",
        variant: "success",
      });
    },
    onError: () => {
      toast({
        title: "Không thể cập nhật",
        description: "Vui lòng thử lại sau.",
        variant: "error",
      });
    },
  });

  const busy = status === "loading" || mutation.isPending;

  const handleClick = () => {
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
      aria-label={saved ? "Bỏ lưu phòng" : "Lưu phòng"}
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
      {variant === "default" && (
        <span>{saved ? "Đã lưu" : "Lưu phòng"}</span>
      )}
    </button>
  );
}
