"use client";

import { Heart, RefreshCw } from "lucide-react";
import Link from "next/link";
import type { ListingCard } from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { EmptyState } from "@/components/data/empty-state";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { Alert } from "@/components/feedback/alert";
import { PageHeader } from "@/components/layout/page-header";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { FavoriteListingCard } from "./favorite-listing-card";
import { getActionErrorMessage } from "@/lib/errors";
import { useAddFavorite, useRemoveFavorite } from "./mutations";
import { useFavorites } from "./queries";

export function FavoritesPage() {
  const favorites = useFavorites();
  const removeFavorite = useRemoveFavorite();
  const addFavorite = useAddFavorite();
  const { toast } = useToast();

  const listings = favorites.data?.listings ?? [];

  const handleRemove = async (listing: ListingCard) => {
    try {
      await removeFavorite.mutateAsync(listing.id);
      toast({
        title: "Đã bỏ lưu tin",
        description: `Tin "${listing.title}" không còn trong danh sách đã lưu.`,
        variant: "success",
        durationMs: 5000,
        action: {
          label: "Hoàn tác",
          onClick: () => {
            void addFavorite.mutateAsync(listing.id).then(
              () => {
                toast({
                  title: "Đã lưu lại tin",
                  description: `Tin "${listing.title}" đã được đưa trở lại danh sách.`,
                  variant: "success",
                });
              },
              (error: unknown) => {
                toast({
                  title: "Không lưu lại được",
                  description: getActionErrorMessage(
                    error,
                    "Không thể lưu lại tin",
                    "tin đăng",
                  ),
                  variant: "error",
                });
              },
            );
          },
        },
      });
    } catch (error) {
      toast({
        title: "Không bỏ lưu được",
        description: getActionErrorMessage(
          error,
          "Không thể bỏ lưu tin",
          "tin đăng",
        ),
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tin đã lưu"
        description="Những tin đăng bạn quan tâm được gom về một nơi để so sánh và quay lại nhanh."
      />

      {favorites.isPending ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 3 }).map((_, index) => (
            <SkeletonCard key={index} variant="row" />
          ))}
        </div>
      ) : favorites.isError ? (
        <Alert variant="destructive" title="Không tải được tin đã lưu">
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
      ) : listings.length === 0 ? (
        <EmptyState
          icon={<Heart className="size-6" aria-hidden />}
          title="Chưa có tin nào được lưu"
          description="Khi xem một tin ưng ý, nhấn vào biểu tượng trái tim để lưu lại và xem ở đây."
          action={
            <Button nativeButton={false} render={<Link href="/tin-dang" />}>
              Tìm phòng ngay
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {listings.length} tin đã lưu
          </p>
          <ul className="space-y-3">
            {listings.map((listing) => (
              <FavoriteListingCard
                key={listing.id}
                listing={listing}
                removing={
                  removeFavorite.isPending &&
                  removeFavorite.variables === listing.id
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
