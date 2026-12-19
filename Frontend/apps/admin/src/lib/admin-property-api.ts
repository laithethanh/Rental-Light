import { createAdminPropertyApi } from "@repo/api-client";
import { api } from "./api";

export const adminPropertyApi = createAdminPropertyApi(api);
