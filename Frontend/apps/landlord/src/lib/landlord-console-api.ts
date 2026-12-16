import { createLandlordConsoleApi } from "@repo/api-client";
import { api } from "./api";

export const landlordConsoleApi = createLandlordConsoleApi(api);
