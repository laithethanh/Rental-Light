import { createAdminOperationsApi } from "@repo/api-client";
import { api } from "./api";

export const adminOperationsApi = createAdminOperationsApi(api);
