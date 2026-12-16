import { createPublicApi } from "@repo/api-client";
import { api } from "./api";

export const publicApi = createPublicApi(api);
