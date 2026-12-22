"use client";

import { usePublicSettings } from "@repo/ui/public-settings";

export function AppName({ className }: { className?: string }) {
  const { settings } = usePublicSettings();

  return <span className={className}>{settings.appName}</span>;
}
