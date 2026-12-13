import { createSettingsApi } from "@repo/api-client";
import { api } from "./api";

export const settingsApi = createSettingsApi(api);
