import { createSupportApi } from "@repo/api-client";
import { api } from "./api";

export const supportApi = createSupportApi(api);
