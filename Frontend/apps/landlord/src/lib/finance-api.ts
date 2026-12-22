import { createFinanceApi } from "@repo/api-client";
import { api } from "./api";

export const landlordFinanceApi = createFinanceApi(api);
