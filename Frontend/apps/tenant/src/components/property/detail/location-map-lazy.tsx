"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";

const LocationMap = dynamic(
  () =>
    import("@/components/property/detail/location-map").then(
      (module) => module.LocationMap,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center bg-surface-sunken">
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <MapPin className="size-4 animate-pulse" aria-hidden />
          Đang tải bản đồ…
        </span>
      </div>
    ),
  },
);

interface LocationMapLazyProps {
  latitude: number;
  longitude: number;
  label: string;
  className?: string;
}

export function LocationMapLazy(props: LocationMapLazyProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;

    if (element === null) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px 0px" },
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={props.className}>
      {visible ? (
        <LocationMap {...props} />
      ) : (
        <div className="flex h-full items-center justify-center bg-surface-sunken">
          <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <MapPin className="size-4" aria-hidden />
            Cuộn để xem bản đồ
          </span>
        </div>
      )}
    </div>
  );
}
