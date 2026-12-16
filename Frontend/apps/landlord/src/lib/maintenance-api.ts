import { createMaintenanceApi } from "@repo/api-client";
import { api } from "./api";

export const maintenanceApi = createMaintenanceApi(api);
