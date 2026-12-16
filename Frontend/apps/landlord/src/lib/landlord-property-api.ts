import { createLandlordPropertyApi } from "@repo/api-client";
import { api } from "./api";

export const landlordPropertyApi = createLandlordPropertyApi(api);
