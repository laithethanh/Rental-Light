"use client";

import type { RegionProvince } from "@repo/types";
import { ChevronDown, MapPin, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { cn } from "@/lib/utils";

const PRICE_RANGES = [
  { label: "Mọi mức giá", value: "" },
  { label: "Dưới 2 triệu", value: "0-2000000" },
  { label: "2 – 3,5 triệu", value: "2000000-3500000" },
  { label: "3,5 – 5 triệu", value: "3500000-5000000" },
  { label: "Trên 5 triệu", value: "5000000-" },
] as const;

interface QuickSearchProps {
  provinces?: RegionProvince[];
  className?: string;
}

export function QuickSearch({ provinces = [], className }: QuickSearchProps) {
  const router = useRouter();
  const [keyword, setKeyword] = useState("");
  const [province, setProvince] = useState("");
  const [price, setPrice] = useState("");

  const hasRegions = provinces.length > 0;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const params = new URLSearchParams();

    if (hasRegions) {
      if (province !== "") {
        params.set("provinceName", province);
      }
    } else {
      const trimmed = keyword.trim();

      if (trimmed !== "") {
        params.set("q", trimmed);
      }
    }

    if (price !== "") {
      const [minPrice, maxPrice] = price.split("-");

      if (minPrice !== undefined && minPrice !== "") {
        params.set("minPrice", minPrice);
      }

      if (maxPrice !== undefined && maxPrice !== "") {
        params.set("maxPrice", maxPrice);
      }
    }

    const query = params.toString();
    router.push(query === "" ? "/tim-phong" : `/tim-phong?${query}`);
  }

  return (
    <form
      role="search"
      aria-label="Tìm phòng nhanh"
      onSubmit={handleSubmit}
      className={cn(
        "flex flex-col gap-2 rounded-2xl border border-border/80 bg-card p-2 shadow-pop sm:flex-row sm:items-center sm:gap-1",
        className,
      )}
    >
      <div className="relative flex min-w-0 flex-1 items-center">
        <MapPin
          className="pointer-events-none absolute left-3 size-5 text-primary"
          aria-hidden
        />

        {hasRegions ? (
          <>
            <label htmlFor="home-search-province" className="sr-only">
              Tỉnh / thành phố
            </label>
            <select
              id="home-search-province"
              name="provinceName"
              value={province}
              onChange={(event) => setProvince(event.target.value)}
              className="h-11 w-full appearance-none rounded-xl bg-transparent pl-11 pr-9 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Toàn quốc</option>
              {provinces.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
          </>
        ) : (
          <>
            <label htmlFor="home-search-q" className="sr-only">
              Khu vực hoặc từ khóa
            </label>
            <input
              id="home-search-q"
              name="q"
              type="search"
              autoComplete="off"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Quận, đường hoặc tên khu vực"
              className="h-11 w-full rounded-xl bg-transparent pl-11 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
          </>
        )}
      </div>

      <div className="hidden h-8 w-px shrink-0 bg-border sm:block" aria-hidden />

      <div className="relative w-full sm:w-44">
        <label htmlFor="home-search-price" className="sr-only">
          Khoảng giá
        </label>
        <select
          id="home-search-price"
          name="price"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          className="h-11 w-full appearance-none rounded-xl bg-transparent pl-3 pr-9 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {PRICE_RANGES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
      </div>

      <button
        type="submit"
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:w-auto"
      >
        <Search className="size-4" aria-hidden />
        Tìm phòng
      </button>
    </form>
  );
}
