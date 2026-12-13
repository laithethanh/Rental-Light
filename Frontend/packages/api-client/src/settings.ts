import type {
  AppSettings,
  UpdateAppSettingsInput,
  UpdateAppSettingsResult,
} from "@repo/types";
import type { ApiClient } from "./client";

export const createSettingsApi = (api: ApiClient) => ({
  get: async (): Promise<AppSettings> => {
    const response = await api.get<{ settings: AppSettings }>("/admin/settings");

    return response.settings;
  },
  update: (input: UpdateAppSettingsInput): Promise<UpdateAppSettingsResult> =>
    api.patch<UpdateAppSettingsResult>("/admin/settings", input),
});

export type SettingsApi = ReturnType<typeof createSettingsApi>;
