import { createFileApi } from "@repo/api-client";
import { api } from "./api";

export const fileApi = createFileApi(api);
