import { useEffect, useState } from "react";
import { cn } from "../lib/cn";

export interface AvatarProps {
  src?: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASS = {
  sm: "size-7 text-[10px]",
  md: "size-9 text-xs",
  lg: "size-12 text-sm",
} as const;

const getInitials = (name: string): string => {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part !== "");

  if (parts.length === 0) return "?";

  const first = parts[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1] ?? "") : "";

  if (last === "") {
    return first.slice(0, 2).toLocaleUpperCase("vi");
  }

  return `${first.slice(0, 1)}${last.slice(0, 1)}`.toLocaleUpperCase("vi");
};

export function Avatar({ src, name, size = "md", className }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const baseClass = cn(
    "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold",
    SIZE_CLASS[size],
    className,
  );

  if (src !== undefined && src !== null && src !== "" && !failed) {
    return (
      <img
        src={src}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        className={cn(baseClass, "object-cover")}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={name}
      className={cn(baseClass, "bg-secondary text-secondary-foreground")}
    >
      {getInitials(name)}
    </span>
  );
}
