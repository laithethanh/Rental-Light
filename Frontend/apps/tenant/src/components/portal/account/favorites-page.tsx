"use client";

import { Heart, RefreshCw } from "lucide-react";
import Link from "next/link";
import type { FavoriteRoom } from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { EmptyState } from "@/components/data/empty-state";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { Alert } from "@/components/feedback/alert";
import { PageHeader } from "@/components/layout/page-header";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { FavoriteRoomCard } from "./favorite-room-card";
import { useRemoveFavorite } from "./mutations";
import { useFavorites } from "./queries";

export function FavoritesPage() {
  const favorites = useFavorites();
  const removeFavorite = useRemoveFavorite();
  const { toast } = useToast();

  const rooms = favorites.data?.rooms ?? [];

  const handleRemove = async (room: FavoriteRoom) => {
    try {
      await removeFavorite.mutateAsync(room.id);
      toast({
        title: "Đã bỏ lưu phòng",
        description: `Phòng ${room.roomNumber} không còn trong danh sách đã lưu.`,
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Không bỏ lưu được",
        description: getApiErrorMessage(error),
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Phòng đã lưu"
        description="Những phòng bạn quan tâm được gom về một nơi để so sánh và quay lại nhanh."
      />

      {favorites.isPending ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 3 }).map((_, index) => (
            <SkeletonCard key={index} variant="row" />
          ))}
        </div>
      ) : favorites.isError ? (
        <Alert variant="destructive" title="Không tải được phòng đã lưu">
          <p>{getApiErrorMessage(favorites.error)}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              void favorites.refetch();
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </Button>
        </Alert>
      ) : rooms.length === 0 ? (
        <EmptyState
          icon={<Heart className="size-6" aria-hidden />}
          title="Chưa có phòng nào được lưu"
          description="Khi xem một phòng ưng ý, nhấn vào biểu tượng trái tim để lưu lại và xem ở đây."
          action={
            <Button nativeButton={false} render={<Link href="/tim-phong" />}>
              Tìm phòng ngay
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {rooms.length} phòng đã lưu
          </p>
          <ul className="space-y-3">
            {rooms.map((room) => (
              <FavoriteRoomCard
                key={room.id}
                room={room}
                removing={
                  removeFavorite.isPending &&
                  removeFavorite.variables === room.id
                }
                onRemove={(target) => {
                  void handleRemove(target);
                }}
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
