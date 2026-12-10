import type { AmenitySummary } from "@repo/types";
import { getAmenityIcon } from "@/components/home/amenity-icon";

export function AmenityChips({ amenities }: { amenities: AmenitySummary[] }) {
  if (amenities.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Chủ trọ chưa cập nhật tiện ích cho phòng này.
      </p>
    );
  }

  return (
    <ul className="flex flex-wrap gap-2">
      {amenities.map((amenity) => {
        const Icon = getAmenityIcon(amenity);

        return (
          <li
            key={amenity.id}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-raised px-3 py-1.5 text-sm text-foreground"
          >
            <Icon className="size-4 text-primary" aria-hidden />
            {amenity.name}
          </li>
        );
      })}
    </ul>
  );
}
