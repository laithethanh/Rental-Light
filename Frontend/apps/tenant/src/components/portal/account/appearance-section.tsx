"use client";

import { Moon, Sun, Monitor, type LucideIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

type ThemeValue = "system" | "light" | "dark";

interface ThemeOption {
  value: ThemeValue;
  label: string;
  description: string;
  icon: LucideIcon;
}

const OPTIONS: ThemeOption[] = [
  {
    value: "system",
    label: "Theo hệ thống",
    description: "Tự đổi theo cài đặt thiết bị.",
    icon: Monitor,
  },
  {
    value: "light",
    label: "Sáng",
    description: "Giao diện nền sáng.",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Tối",
    description: "Dịu mắt khi dùng buổi tối.",
    icon: Moon,
  },
];

const emptySubscribe = () => () => {};

function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();

  const current = (mounted ? (theme as ThemeValue | undefined) : undefined) ?? "system";

  return (
    <div
      role="radiogroup"
      aria-label="Chọn giao diện"
      className="grid gap-2 sm:grid-cols-3"
    >
      {OPTIONS.map((option) => {
        const active = current === option.value;
        const Icon = option.icon;

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(option.value)}
            className={cn(
              "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "border-primary bg-primary/5"
                : "border-border hover:bg-muted",
            )}
          >
            <span
              className={cn(
                "inline-flex size-9 shrink-0 items-center justify-center rounded-lg",
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">
                {option.label}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {option.description}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
