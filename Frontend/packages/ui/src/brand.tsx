"use client";

import { useId, type SVGProps } from "react";
import { cn } from "./lib/cn";

export const BRAND_NAME = "Rental Light";
export const BRAND_TAGLINE = "Thuê nhà nhẹ nhàng";

export function splitBrandName(name: string): {
  lead: string;
  accent: string;
} {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return { lead: "", accent: BRAND_NAME };
  }

  if (parts.length === 1) {
    return { lead: "", accent: parts[0]! };
  }

  return {
    lead: parts.slice(0, -1).join(" "),
    accent: parts[parts.length - 1]!,
  };
}

export function BrandEmblem({
  logoUrl,
  className,
}: {
  logoUrl: string | null;
  className?: string;
}) {
  if (logoUrl !== null && logoUrl !== "") {
    return (
      <img
        src={logoUrl}
        alt=""
        className={cn("size-6 shrink-0 rounded-lg object-cover", className)}
      />
    );
  }

  return <BrandMark className={className} />;
}

export function BrandMark({
  className,
  ...props
}: SVGProps<SVGSVGElement>) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gid = (name: string) => `rl-${name}-${uid}`;
  const url = (name: string) => `url(#${gid(name)})`;

  return (
    <svg
      viewBox="-.5 -.5 266 266"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      className={cn("size-6 shrink-0", className)}
      {...props}
    >
      <defs>
        <radialGradient
          id={gid("g1")}
          gradientUnits="userSpaceOnUse"
          cx="75"
          cy="46.805"
          r="107.084"
        >
          <stop offset="0" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#93c5fd" />
        </radialGradient>
        <radialGradient
          id={gid("g2")}
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(175.875 56.736) rotate(60) scale(1 0.5) translate(-175.875 -56.736)"
          cx="175.875"
          cy="56.736"
          r="344.683"
        >
          <stop offset="0" stopColor="#bfdbfe" />
          <stop offset="1" stopColor="#2563eb" />
        </radialGradient>
        <linearGradient
          id={gid("g3")}
          gradientUnits="userSpaceOnUse"
          x1="131.328"
          y1="160.52"
          x2="235.872"
          y2="57.059"
        >
          <stop offset="0" stopColor="#2563eb" />
          <stop offset=".387" stopColor="#60a5fa" />
          <stop offset=".863" stopColor="#93c5fd" />
          <stop offset="1" stopColor="#bfdbfe" />
        </linearGradient>
        <radialGradient
          id={gid("g10")}
          gradientUnits="userSpaceOnUse"
          cx="86.92"
          cy="177.524"
          r="47.266"
        >
          <stop offset="0" stopColor="#1d4ed8" />
          <stop offset=".423" stopColor="#2563eb" />
          <stop offset="1" stopColor="#60a5fa" />
        </radialGradient>
        <linearGradient
          id={gid("g12")}
          gradientUnits="userSpaceOnUse"
          x1="132.048"
          y1="252.942"
          x2="214.933"
          y2="164.757"
        >
          <stop offset="0" stopColor="#1d4ed8" />
          <stop offset=".597" stopColor="#2563eb" />
          <stop offset=".765" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#93c5fd" />
        </linearGradient>
        <radialGradient
          id={gid("g13")}
          gradientUnits="userSpaceOnUse"
          cx="99.827"
          cy="215.636"
          r="75.124"
        >
          <stop offset="0" stopColor="#1d4ed8" />
          <stop offset=".405" stopColor="#2563eb" />
          <stop offset=".72" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#60a5fa" />
        </radialGradient>
      </defs>
      <path
        d="M147.7 176.59l14.24-1.65c23.48-4.68 31.47-15.04 42.11-31.84 6.22-8.96 8.08-14.94 11.06-21.58l-20.42 4.57 9.64-6.23 14.7-11.79c4.75-7 8.74-44.79 2.04-62.99l-3.21-10.36-10.58 17.35-18.2 18.57-23.2 16.27-10.89 26.97.61-21.87-7.95 4.73c-28.29 16.84-31.11 23.58-36.41 45.73l4.17 4.35 9.59 8.47 4.83 3.6 25.72-20.94 21.7-22 16.53-19.32c.96.45-18.66 33.31-52.93 62.18l-5.58 4.29 8 9.42Z"
        fill={url("g3")}
      />
      <path
        d="M125.89 24.78 30.37 106.13c-12.5 11.2-3.2 23.9 10.15 24.07H63.1V124.13a6.5 6.5 0 00-6.5-6.5H40.12l92.22-82.56Z"
        fill={url("g2")}
      />
      <path
        d="M206.06 159.14l-4.15 3.71-.2 41.76a8.2 8.2 0 01-9.2 6.41l-34.07.04-62.71-.03-2.67 2.81a6.38 6.38 0 004.14 10.17l49.24-.06 48.83.05a20.56 20.56 0 0019.78-20.73l-.1-43.72Z"
        fill={url("g12")}
      />
      <path
        d="M135.27 163.1l-17.53 14.62-17.18 10.35-13.86 7.92 5.95 2.23c9 3.2 34.79 12.19 74.35-15.36 11.69-4.42-8.46-.58-19.3-6.27Z"
        fill={url("g13")}
      />
      <path
        d="M100.53 137.24l-2.5 3.73c-3.35 4.99-10.07 22.84-10.04 37.74l.01 6.51 17.61-9.8 24.22-16.53-18.59-16.42-1.63 8.66-1.69-9.21Z"
        fill={url("g10")}
      />
      <path
        d="M132.34 35.07l40.01 35.24 10.91-8.63-41.66-36.37a18.85 18.85 0 00-15.71-.53Z"
        fill={url("g1")}
      />
      <path d="M50.1 129.8V188.35a6.5 6.5 0 0013 0V129.8Z" fill="#1d4ed8" />
      <path
        d="M95.57 198.93l-8.87-2.94-14.76 6.92-13.86 5.89-13.02 4.32c-8.95 2.6-6.74 12.6 2.74 10.74l19.6-9.02-13.69 4.29-8.25-4.45 22.98-6.64.9 5.76Z"
        fill="#2563eb"
      />
      <path
        d="M69.34 213.8l-.44-6.42-24.22 7.21 8.98 5.08 13.74-4.83Z"
        fill="#2563eb"
      />
      <path d="M214.95 159.55l.03-13.78-8.92 13.37Z" fill="#93c5fd" />
      <path d="M107.92 141.92l-.74-14.03-6.65 9.35Z" fill="#60a5fa" />
    </svg>
  );
}
