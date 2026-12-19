import type { HouseImage } from "@repo/types";
import { MediaGallery } from "@repo/ui";

export interface HouseGalleryProps {
  images: readonly HouseImage[];
  onReload?: () => void;
  reloading?: boolean;
}

export function HouseGallery({
  images,
  onReload,
  reloading = false,
}: HouseGalleryProps) {
  return (
    <MediaGallery
      images={images}
      title="Ảnh nhà"
      description="Ảnh được tải qua liên kết ký có thời hạn. Bấm vào ảnh để phóng to."
      altPrefix="Ảnh nhà"
      primaryBadgeLabel="Ảnh chính"
      emptyTitle="Chưa có ảnh"
      emptyDescription="Chủ trọ chưa tải ảnh nào cho nhà này."
      reloadLabel="Tải lại ảnh"
      onReload={onReload}
      reloading={reloading}
    />
  );
}
