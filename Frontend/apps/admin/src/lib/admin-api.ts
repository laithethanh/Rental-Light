import { createAdminApi } from "@repo/api-client";
import { api } from "./api";

export const adminApi = createAdminApi(api);
