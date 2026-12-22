"use client";

import { createPublicApi, type ApiClient } from "@repo/api-client";
import { setFormattingSettings } from "@repo/formatters";
import type { PublicAppSettings } from "@repo/types";
import { useQuery } from "@tanstack/react-query";
import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { BRAND_NAME, splitBrandName } from "./brand";

export const PUBLIC_SETTINGS_QUERY_KEY = ["public-settings"] as const;

export const DEFAULT_PUBLIC_SETTINGS: PublicAppSettings = {
  appName: BRAND_NAME,
  logoUrl: null,
  supportPhone: "1900 0000",
  supportEmail: "hotro@rentallight.vn",
  currency: "VND",
  timeZone: "Asia/Ho_Chi_Minh",
  paymentProvider: "vnpay",
};

export interface PublicSettingsContextValue {
  settings: PublicAppSettings;
  isLoading: boolean;
}

const PublicSettingsContext = createContext<PublicSettingsContextValue>({
  settings: DEFAULT_PUBLIC_SETTINGS,
  isLoading: false,
});

const normalizeSettings = (
  data: PublicAppSettings | undefined,
): PublicAppSettings => {
  if (data === undefined) {
    return DEFAULT_PUBLIC_SETTINGS;
  }

  const appName = data.appName?.trim() ?? "";
  const supportPhone = data.supportPhone?.trim() ?? "";
  const supportEmail = data.supportEmail?.trim() ?? "";
  const currency = data.currency?.trim().toUpperCase() ?? "";
  const timeZone = data.timeZone?.trim() ?? "";

  return {
    ...DEFAULT_PUBLIC_SETTINGS,
    ...data,
    appName: appName === "" ? DEFAULT_PUBLIC_SETTINGS.appName : appName,
    logoUrl: data.logoUrl ?? null,
    supportPhone:
      supportPhone === "" ? DEFAULT_PUBLIC_SETTINGS.supportPhone : supportPhone,
    supportEmail:
      supportEmail === "" ? DEFAULT_PUBLIC_SETTINGS.supportEmail : supportEmail,
    currency:
      /^[A-Z]{3}$/.test(currency)
        ? currency
        : DEFAULT_PUBLIC_SETTINGS.currency,
    timeZone:
      timeZone === "" ? DEFAULT_PUBLIC_SETTINGS.timeZone : timeZone,
  };
};

export function PublicSettingsProvider({
  api,
  children,
}: {
  api: ApiClient;
  children: ReactNode;
}) {
  const query = useQuery({
    queryKey: PUBLIC_SETTINGS_QUERY_KEY,
    queryFn: () => createPublicApi(api).getSettings(),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const settings = useMemo(
    () => normalizeSettings(query.data),
    [query.data],
  );

  setFormattingSettings({
    timeZone: settings.timeZone,
    currency: settings.currency,
  });

  const value = useMemo(
    () => ({ settings, isLoading: query.isLoading }),
    [settings, query.isLoading],
  );

  return (
    <PublicSettingsContext.Provider value={value}>
      {children}
    </PublicSettingsContext.Provider>
  );
}

export function usePublicSettings(): PublicSettingsContextValue {
  return useContext(PublicSettingsContext);
}

export function useBrandIdentity() {
  const { settings } = usePublicSettings();

  return useMemo(
    () => ({
      ...settings,
      ...splitBrandName(settings.appName),
    }),
    [settings],
  );
}
