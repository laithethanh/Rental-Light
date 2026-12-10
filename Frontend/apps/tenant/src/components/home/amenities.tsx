import Link from "next/link";
import { Container } from "@/components/layout/container";
import { getAmenityIcon } from "@/components/home/amenity-icon";
import { getPopularAmenities } from "@/lib/public-data";

function AmenitiesHeader() {
  return (
    <div className="max-w-2xl">
      <h2
        id="home-amenities-title"
        className="text-h1 font-extrabold text-foreground"
      >
        Tiện ích phổ biến
      </h2>
      <p className="mt-3 text-body text-muted-foreground">
        Chọn nhanh những gì bạn cần cho cuộc sống hằng ngày.
      </p>
    </div>
  );
}

export function AmenitiesSkeleton() {
  return (
    <section aria-labelledby="home-amenities-title" className="py-[var(--section-y)]">
      <Container>
        <AmenitiesHeader />
        <div className="mt-6 flex flex-wrap gap-2.5">
          {[0, 1, 2, 3, 4, 5].map((key) => (
            <div
              key={key}
              className="h-10 w-32 animate-pulse rounded-full bg-muted"
            />
          ))}
        </div>
      </Container>
    </section>
  );
}

export async function PopularAmenities() {
  const result = await getPopularAmenities(8);

  if (!result.ok || result.data.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="home-amenities-title"
      className="py-[var(--section-y)]"
    >
      <Container>
        <AmenitiesHeader />
        <ul className="mt-6 flex flex-wrap gap-2.5">
          {result.data.map((amenity) => {
            const Icon = getAmenityIcon(amenity);

            return (
              <li key={amenity.id}>
                <Link
                  href={`/tim-phong?amenities=${amenity.id}`}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-card transition-colors hover:border-primary/40 hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Icon className="size-4 text-primary" aria-hidden />
                  {amenity.name}
                </Link>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
