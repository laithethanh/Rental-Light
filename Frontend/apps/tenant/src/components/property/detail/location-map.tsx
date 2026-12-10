"use client";

import L, { type Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface LocationMapProps {
  latitude: number;
  longitude: number;
  label: string;
  className?: string;
}

export function LocationMap({
  latitude,
  longitude,
  label,
  className,
}: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;

    if (container === null) {
      return;
    }

    let map: LeafletMap | null = null;
    let cancelled = false;

    try {
      map = L.map(container, {
        center: [latitude, longitude],
        zoom: 16,
        scrollWheelZoom: false,
        zoomControl: true,
        attributionControl: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);

      const pin = L.circleMarker([latitude, longitude], {
        radius: 9,
        weight: 3,
        color: "#2563eb",
        fillColor: "#2563eb",
        fillOpacity: 0.85,
      }).addTo(map);

      const popup = document.createElement("span");
      popup.textContent = label;
      pin.bindPopup(popup);

      window.requestAnimationFrame(() => map?.invalidateSize());
    } catch {
      queueMicrotask(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });
    }

    return () => {
      cancelled = true;
      map?.remove();
      map = null;
    };
  }, [label, latitude, longitude]);

  if (failed) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-2 bg-surface-sunken text-center text-sm text-muted-foreground",
          className,
        )}
      >
        <MapPin className="size-6" aria-hidden />
        Không tải được bản đồ. Vị trí vẫn hiển thị phía trên.
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative isolate z-0 overflow-hidden bg-surface-sunken [&_.leaflet-container]:h-full [&_.leaflet-container]:w-full [&_.leaflet-container]:bg-surface-sunken [&_.leaflet-control-attribution]:text-[10px] dark:[&_.leaflet-tile-pane]:brightness-[0.72] dark:[&_.leaflet-tile-pane]:contrast-[1.08]",
        className,
      )}
    >
      <div
        ref={containerRef}
        role="region"
        aria-label={`Bản đồ vị trí — ${label}`}
        className="h-full w-full"
      />
    </div>
  );
}
