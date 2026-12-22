"use client";

import { PublicSettingsProvider } from "@repo/ui/public-settings";
import type { ReactNode } from "react";
import { api } from "@/lib/api";

export function TenantPublicSettingsProvider({
  children,
}: {
  children: ReactNode;
}) {
  return <PublicSettingsProvider api={api}>{children}</PublicSettingsProvider>;
}
